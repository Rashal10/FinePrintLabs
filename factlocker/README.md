# FactLocker

Checks whether a rewrite or summary kept the facts of the original. It does not care who wrote the rewrite: a person, ChatGPT or your own model.

```python
from factlocker import check

report = check("The late fee is $25, due within 30 days.", "You must pay a $250 late fee in 30 days.")
report.verdict       # "problems"
report.problems[0]   # changed: "$25" became "$250", with the position in both texts
```

It is plain Python with no dependencies and no AI model, so it is fast, gives the same answer every time and runs inside a web browser.

## What it checks

| Check | Status | Shown as |
|---|---|---|
| Amounts, percentages, dates, times, periods, phone numbers and links | Most reliable | Problem |
| Whether a limit is still a minimum or maximum | Often missed | Problem, when noticed |
| "must", "may" and "not", who has to do what, exceptions | **Experimental: often wrong** | "Check this yourself" |
| Anything it cannot match | | "Not verified", never "OK" |

A "clear" result means no difference was found. It is not proof that the rewrite is right.

## Also included

`factlocker.insights` reads a single document: duties and deadlines (`action_card`), date arithmetic (`due_date`), calendar files (`calendar_file`), wording to watch out for (`traps`) and differences between versions (`compare_versions`). Trap finding is a list of patterns and will miss things.

## Use

```bash
pip install ./factlocker
factlocker check original.txt rewrite.txt     # exit code 1 if a value changed
factlocker changes old-lease.txt new-lease.txt
factlocker actions letter.txt
factlocker traps contract.txt
```

## Limits

- English only, and US date order for `4/5/2026`.
- "You" and "we" are not linked to the parties in the original, so swapping them is usually missed.
- "More than one" and "at least once" are not treated as amounts.
- Business days skip weekends but not public holidays.

This is information, not legal advice.

## Test

```bash
pip install -e "./factlocker[test]" && pytest factlocker/tests
```
