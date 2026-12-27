import pytest

from factlocker import check, extract
from factlocker.facts import mismatched_numbers, sentences
from factlocker.mutate import mutate


def values(text, kind):
    return [f.value for f in extract(text) if f.kind == kind]


@pytest.mark.parametrize("text, kind, value", [
    ("Reply within thirty (30) days.", "duration", ("day", 30)),
    ("Reply within 30 business days.", "duration", ("business day", 30)),
    ("Lasts two years.", "duration", ("month", 24)),
    ("Give one hundred eighty days' notice.", "duration", ("day", 180)),
    ("Pay by Friday.", "date", ("weekday", "friday")),
    ("Pay by April 15, 2024.", "date", ("ymd", 2024, 4, 15)),
    ("Pay by 4/15/2024.", "date", ("ymd", 2024, 4, 15)),
    ("Due the first Monday of March.", "date", ("nth", 1, "monday", 3)),
    ("Closes at 5:00 p.m. today.", "time", (1020,)),
    ("Costs $1,450.50.", "money", ("USD", 1450.5)),
    ("Costs $1.5 million.", "money", ("USD", 1500000)),
    ("Costs ₹1,00,000.", "money", ("INR", 100000)),
    ("Interest of 6.5 percent.", "percent", (6.5,)),
    ("See Section 12(b).", "reference", ("section", "12(b)")),
    ("Use Form W-2.", "reference", ("form", "w-2")),
    ("See § 668.187(a)(1) that applies.", "reference", ("section", "668.187(a)(1)")),
    ("As paragraph (a)(1)(ii) requires.", "reference", ("paragraph", "(a)(1)(ii)")),
    ("Call 1-800-555-0199.", "contact", ("phone", "8005550199")),
])
def test_values_are_normalized(text, kind, value):
    assert values(text, kind) == [value]


@pytest.mark.parametrize("text", [
    "You may 15 of these forms use.", "The form was signed by the clerk.", "Give us feedback, baby.", "Form a team."])
def test_ordinary_words_are_not_dates_or_references(text):
    assert not [f for f in extract(text) if f.kind in ("date", "reference")]


def test_positions_match_the_original_text():
    text = "“Pay $25” — then wait 30 days’ time."
    for fact in extract(text):
        assert text[fact.start:fact.end].startswith(fact.text[:2])


def test_abbreviations_do_not_end_sentences():
    assert len(sentences("Open at 5 p.m. on Monday under Sec. 5 of U.S. law. Then leave.")) == 2


def test_words_and_digits_that_disagree():
    assert mismatched_numbers("within thirty (60) days")
    assert not mismatched_numbers("within thirty (30) days")


@pytest.mark.parametrize("source, rewrite", [
    ("Submit no later than April 15, 2024.", "Submit by April 15, 2024."),
    ("The lessee shall remit payment within thirty (30) days.", "The tenant must pay within 30 days."),
    ("Cancel no later than 14 days before the renewal date.", "Cancel at least 14 days before the renewal date."),
    ("The fine is not exceeding $1,000.", "The fine is up to $1,000."),
    ("The tenant shall not sublet the premises.", "The tenant can't sublet the home."),
    ("Failure to pay by May 1 will result in a $20 fee.", "If you do not pay by May 1, you will be charged $20."),
    ("Records must be kept for not less than 7 years.", "Keep records for at least 7 years."),
    ("The tenant must notify the landlord of any leak.", "The tenant must tell the landlord about any leak."),
    ("Leave may not exceed 104 hours per year.", "You cannot take more than 104 hours of leave per year."),
    ("If you are 18 years old or older, you must sign.", "If you are 18 or older, you must sign."),
    ("Funds shall be used only for repairs.", "The money may be used only for repairs."),
    ("You have fifty (50) days, rather than thirty (30) days, to ship.", "You have 50 days instead of 30 to ship."),
    ("The rate may be lowered to no less than 75 percent.", "The rate may be lowered, but not below 75 percent."),
    ("Customers may opt out at no cost.", "Customers can opt out for free."),
    ("A request must arrive in no case less than five days before the hearing.", "Your request must arrive at least five days before the hearing."),
])
def test_good_rewrites_raise_no_alarm(source, rewrite):
    assert check(source, rewrite).alarms == []


@pytest.mark.parametrize("source, rewrite, status, kind", [
    ("The late fee is $25.", "The late fee is $2,500.", "changed", "money"),
    ("Reply within 30 days.", "Reply within 30 weeks.", "changed", "duration"),
    ("Reply within 30 days.", "Reply soon.", "missing", "duration"),
    ("Reply to the office.", "Reply to the office within 10 days.", "added", "duration"),
    ("Keep records for at least 7 years.", "Keep records for up to 7 years.", "changed", "duration"),
    ("Rent is $900 per month.", "Rent is $900 per week.", "changed", "money"),
    ("The late fee is $25 and the deposit is $500.", "The late fee is $500 and the deposit is $25.", "changed", "money"),
    ("The tenant shall not enter the garage.", "The tenant shall enter the garage.", "changed", "obligation"),
    ("The deposit is refundable.", "The deposit is not refundable.", "changed", "obligation"),
    ("You must sign the form.", "You may sign the form.", "changed", "obligation"),
    ("The tenant must notify the landlord.", "The landlord must notify the tenant.", "changed", "party"),
    ("Pets are banned, except service dogs.", "Pets are banned.", "missing", "condition"),
    ("No benefits may be paid to visitors.", "Benefits may be paid to visitors.", "changed", "obligation"),
    ("You cannot take more than 104 hours of leave.", "You can take more than 104 hours of leave.", "changed", "duration"),
    ("If the airline does not offer a seat, it must pay you.", "If the airline does offer a seat, it must pay you.", "changed", "obligation"),
    ("Mail the form to the state office. You must keep a copy of the form.", "Mail the form to the state office. You may keep a copy of the form.", "changed", "obligation"),
])
def test_bad_rewrites_are_caught(source, rewrite, status, kind):
    assert (status, kind) in {(f.status, f.kind) for f in check(source, rewrite).alarms}


def test_verdict_never_promises_more_than_was_checked():
    assert check("Hello there.", "Hi.").verdict == "empty"
    assert check("You must sign the form.", "Lovely weather today.").verdict == "review"
    assert check("Pay $25 by May 1.", "Pay $25 by May 1.").verdict == "clear"


def test_only_tested_checks_are_called_problems():
    assert check("The fee is $25.", "The fee is $250.").verdict == "problems"
    report = check("The tenant shall not enter the garage.", "The tenant shall enter the garage.")
    assert report.verdict == "warnings"
    assert report.alarms and not report.problems
    assert all(f["experimental"] for f in report.to_dict()["findings"] if f["alarm"])


def test_every_rule_in_the_rewrite_gets_an_answer():
    source = "Mail the form by May 1."
    rewrite = "Mail the form by May 1. Dogs must wear bells."
    report = check(source, rewrite)
    assert report.verdict != "clear"
    assert any(f.rewrite and "bells" in f.rewrite["text"] for f in report.findings if f.status == "unverified")


def test_findings_quote_the_exact_source():
    source = "The late fee is $25."
    finding = check(source, "The late fee is $2,500.").alarms[0]
    assert source[finding.source["start"]:finding.source["end"]] == finding.source["text"] == "$25"


@pytest.mark.parametrize("source, rewrite", [("", ""), ("", "Pay $5."), ("Pay $5.", ""), ("...", "\n\n")])
def test_empty_input(source, rewrite):
    check(source, rewrite).to_dict()


def test_each_mutation_plants_one_edit():
    source = "The tenant must pay the landlord $900 within 5 days, unless exempt."
    kinds = {m.kind for m in mutate(source, source)}
    assert {"amount_times_10", "period_changed", "must_became_may", "parties_swapped", "exception_dropped"} <= kinds
