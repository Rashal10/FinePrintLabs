import base64
import io
import json
import zipfile
from datetime import date, datetime

import pytest

from factlocker import api, cli
from factlocker.api import run
from factlocker.insights import action_card, calendar_file, compare_versions, deadlines, due_date, traps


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


# --- costs, next steps, sender, Word files ---------------------------------------------------

def _read(text):
    return json.loads(run("read", json.dumps({"text": text})))


def test_costs_say_what_each_amount_is_for():
    costs = _read("Your plan costs $38.00 per month for the first 6 months. After that, the price is $62.00 per month. "
                  "The setup fee is $30. If a payment fails, we will charge a returned payment fee of $20.00. We will refund you $50.")["costs"]
    assert [(c["amount"], c["label"], c["every"], c["when"], c["from"], c["to"]) for c in costs] == [
        (38, "Plan", "month", "regular", 1, 6), (62, "Price", "month", "regular", 7, None), (30, "Setup fee", None, "once", 1, None),
        (20, "Returned payment fee", None, "if", 1, None), (50, "", None, "back", 1, None)]


@pytest.mark.parametrize("sentence, who, action, topic", [
    ("To stop the renewal, you must send written notice at least 60 days before the end of the term.", "you", "Send written notice to stop the renewal", "leave"),
    ("You must pay the full amount within 14 days of receiving this notice.", "you", "Pay the full amount", "pay"),
    ("Within 30 days of receipt, the tenant must return the keys.", "you", "Return the keys", None),
    ("We may ask the court to end your lease within 30 days of this notice.", "them", "Ask the court to end your lease", None),
    ("If you want to opt out of arbitration, you must write to us by June 30, 2027.", "you", "Write to us", "arbitration"),
    ("To do so, you must send us a request no later than March 20, 2027.", "you", "Send us a request", None),
    ("You must not enter within 10 days of treatment.", "you", None, None),
])
def test_deadlines_say_who_must_do_what(sentence, who, action, topic):
    (item,) = _read(sentence)["card"]["deadlines"]
    assert (item["who"], item["action"], item["topic"]) == (who, action, topic)


@pytest.mark.parametrize("first_line, name", [
    ("EXAMPLE FITNESS CLUB", "Example Fitness Club"), ("Bank of Example", "Bank of Example"), ("Dear Sam,", None), ("Rental agreement", None),
    ("Notice about unpaid rent", None), ("You must pay the rent.", None), ("12345 Main Street", None)])
def test_sender_is_only_named_when_the_first_line_is_a_name(first_line, name):
    assert _read(first_line + "\n\nYou must pay $5.")["sender"] == name


@pytest.mark.parametrize("sentence, title", [
    ("This Agreement shall continue in effect thereafter until terminated by either party.", "Renews by itself"),
    ("The term will be automatically extended for one year.", "Renews by itself"),
    ("Either party may terminate this agreement by giving the other party thirty days' prior written notice.", "It can be ended early"),
    ("In no event will either party be liable for any indirect damages.", "They limit what they owe you"),
    ("Your liability shall not exceed fifty dollars.", "They limit what they owe you"),
    ("You agree to indemnify the company.", "You may have to cover their losses")])
def test_wording_from_real_contracts(sentence, title):
    assert title in [t["title"] for t in _read(sentence)["traps"]]


def test_a_right_that_does_not_extend_is_not_a_renewal():
    assert "Renews by itself" not in [t["title"] for t in _read("The parties may agree in writing to extend this agreement.")["traps"]]


def _docx(body, name="word/document.xml"):
    data = io.BytesIO()
    with zipfile.ZipFile(data, "w") as z:
        z.writestr(name, f'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>{body}</w:body></w:document>')
    return base64.b64encode(data.getvalue()).decode()


def test_word_files_keep_paragraphs_and_drop_deleted_text():
    file = _docx("<w:p><w:r><w:t>Pay </w:t></w:r><w:r><w:t>$5.</w:t></w:r></w:p><w:p><w:del><w:r><w:delText>Old</w:delText></w:r></w:del><w:r><w:t>New</w:t><w:br/><w:t>line</w:t></w:r></w:p>")
    assert json.loads(run("word", json.dumps({"file": file}))) == {"text": "Pay $5.\n\nNew\nline"}


@pytest.mark.parametrize("file", [base64.b64encode(b"not a zip").decode(), _docx("", "other.xml")])
def test_a_broken_word_file_gives_a_message(file):
    assert "could not be opened" in json.loads(run("word", json.dumps({"file": file})))["error"]
