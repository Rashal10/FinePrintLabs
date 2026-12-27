import json
from datetime import date, datetime

import pytest

from factlock import api, cli
from factlock.insights import action_card, calendar_file, compare_versions, deadlines, due_date, traps


@pytest.mark.parametrize("text, count, unit, direction, event", [
    ("You must appeal within thirty (30) days of receipt of this notice.", 30, "day", "after", "receipt of this notice"),
    ("Reply no later than 10 business days after the hearing.", 10, "business day", "after", "the hearing"),
    ("Give notice at least two weeks before the renewal date.", 2, "week", "before", "the renewal date"),
    ("You must respond within 60 days.", 60, "day", "after", None),
])
def test_countdowns(text, count, unit, direction, event):
    [found] = deadlines(text)
    assert (found["count"], found["unit"], found["direction"], found["event"]) == (count, unit, direction, event)


def test_fixed_dates_and_lengths():
    [found] = deadlines("Pay by April 15, 2027.")
    assert (found["year"], found["month"], found["day"]) == (2027, 4, 15)
    assert deadlines("The lease lasts up to 12 months.") == []
    assert deadlines("The hearing was held on May 2, 2024.") == []


@pytest.mark.parametrize("start, count, unit, direction, expected", [
    (date(2026, 1, 31), 1, "month", "after", date(2026, 2, 28)),
    (date(2024, 2, 29), 1, "year", "after", date(2025, 2, 28)),
    (date(2026, 1, 2), 30, "day", "after", date(2026, 2, 1)),
    (date(2026, 1, 2), 1, "business day", "after", date(2026, 1, 5)),
    (date(2026, 1, 5), 1, "business day", "before", date(2026, 1, 2)),
    (date(2026, 3, 15), 2, "week", "before", date(2026, 3, 1)),
    (date(2026, 1, 15), 2, "month", "before", date(2025, 11, 15)),
    (date(2026, 1, 1), 48, "hour", "after", None),
])
def test_due_dates(start, count, unit, direction, expected):
    assert due_date(start, count, unit, direction) == expected


def test_calendar_file_is_valid():
    text = calendar_file([{"date": "2026-12-31", "title": "Pay rent, now; ok", "notes": "é" * 100}], datetime(2026, 1, 1))
    assert "DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101" in text
    assert "SUMMARY:Pay rent\\, now\\; ok" in text
    assert all(len(line.encode()) <= 75 for line in text.split("\r\n"))
    assert "é" * 100 in text.replace("\r\n ", "")


def test_action_card_quotes_the_document():
    text = "You must pay $50 by May 1, 2027. You may appeal. Do not send cash; you cannot pay in cash. If you do not pay, you will lose your place."
    card = action_card(text)
    assert [i["quote"]["text"] for i in card["must"]] == ["You must pay $50 by May 1, 2027."]
    assert card["must_not"] and card["may"] and card["consequences"]
    assert [f["kind"] for f in card["must"][0]["facts"]] == ["money", "date"]
    for group in ("must", "must_not", "may", "consequences"):
        for item in card[group]:
            q = item["quote"]
            assert text[q["start"]:q["end"]] == q["text"]


@pytest.mark.parametrize("text, title", [
    ("This plan automatically renews each year.", "Renews by itself"),
    ("The deposit is non-refundable.", "Money you will not get back"),
    ("We may change these terms at any time.", "They can change the terms"),
    ("Disputes go to binding arbitration.", "Limits on going to court"),
    ("Pay within thirty (60) days.", "The number and the word disagree"),
    ("To cancel, you must give written notice at least 60 days before the end date.", "Cancelling has a deadline"),
])
def test_traps(text, title):
    assert title in [t["title"] for t in traps(text)]


def test_plain_text_has_no_traps():
    assert traps("The office is open on Monday. Bring your form and a pen.") == []


def test_versions_show_only_what_changed():
    old = "Rent is $900 per month. Pets are allowed. The tenant must pay by the 1st of each month. Parking is free."
    new = "Rent is $950 per month. Pets are not allowed. The tenant must pay by the 1st of each month. A cleaning fee of $75 applies."
    changes = compare_versions(old, new)
    assert {(c["type"], (c["new"] or c["old"])["text"]) for c in changes} == {
        ("changed", "Rent is $950 per month."), ("changed", "Pets are not allowed."),
        ("removed", "Parking is free."), ("added", "A cleaning fee of $75 applies.")}
    assert compare_versions(old, old) == []
    assert compare_versions("A is due.  B is late.", "B is late. A is due.") == []


def test_api_returns_json():
    result = json.loads(api.run("check", json.dumps({"source": "Pay $5.", "rewrite": "Pay $50."})))
    assert result["verdict"] == "problems"
    assert json.loads(api.run("due", json.dumps({"event": "2026-01-02", "count": 1, "unit": "day"}))) == {"date": "2026-01-03", "weekend": True}
    assert "error" in json.loads(api.run("facts", json.dumps({"text": "x" * (api.MAX_CHARS + 1)})))


def test_command_line(tmp_path, capsys):
    a, b = tmp_path / "a.txt", tmp_path / "b.txt"
    a.write_text("Pay ₹500 by May 1.", encoding="utf-8")
    b.write_text("Pay ₹5000 by May 1.", encoding="utf-8")
    assert cli.main(["check", str(a), str(b)]) == 1
    assert "CHANGED" in capsys.readouterr().out
    assert cli.main(["check", str(a), str(a)]) == 0


def test_version_details_talk_about_versions():
    changes = compare_versions("You may not sublet the apartment.", "You may sublet the apartment.")
    assert changes[0]["type"] == "changed"
    assert "old version" in changes[0]["details"][0] and "rewrite" not in changes[0]["details"][0]


def test_plant_reports_what_was_changed():
    text = "Pay the $250 fee within 30 days."
    planted = json.loads(api.run("plant", json.dumps({"source": text, "rewrite": text})))
    assert planted and all(p["text"] != text for p in planted)
