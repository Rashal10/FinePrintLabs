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
| Amounts, percentages, dates, times, periods, phone numbers and links | Passed our accuracy bar | Problem |
| Whether a limit is still a minimum or maximum | Often missed (about half) | Problem, when noticed |
| "must", "may" and "not", who has to do what, exceptions | **Experimental: failed our bar** | "Check this yourself" |
| Anything it cannot match | | "Not verified", never "OK" |

A "clear" result means no difference was found. It is not proof that the rewrite is right.

## How well it works

We plant one error at a time in a good rewrite and see whether FactLocker notices. The text is US federal regulations drawn at random. The rules were frozen in git before each test set was scored, and each set was scored once.

| First score on unseen text | Round 1 | Round 2 |
|---|---|---|
| Rewrites / planted errors | 31 / 202 | 70 / 273 |
| Changed periods, amounts, dates and percentages caught | 52 of 52 | 63 of 63 |
| "At least" and "at most" flips caught | 8 of 18 | 10 of 17 |
| Wrong "not" caught | 36 of 55 (65%) | 41 of 70 (59%) |
| All planted errors caught | 73.8% | 79.8% |
| Good rewrites with any false alarm | 25.8% | 17.1% |
| Good rewrites with a false alarm from value checks | 9.7% | 7.1% |

The bar was 95% caught and at most 10% false alarms. Checks that a value itself is unchanged met it. Checks on "not" did not, which is why they are labelled experimental. After round 1 the rules were improved, then tested on new text for round 2. Small parsing fixes came after round 2; `bench/reports/after-fixes.json` has those later numbers, which are not a fair test because the rules had seen the text.

**Read these numbers with care.** The same author (an AI) wrote the rules and the rewrites, and no person has checked the pairs yet (`"reviewed": false`). The planted errors are simple. Round 1 had only period changes among its value errors; round 2 had just 6 changed amounts.

ROUGE-L, a common summary score, still gives a rewrite 0.95 out of 1 after an error is planted.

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

## Test and measure

```bash
pip install -e "./factlocker[test]" && pytest factlocker/tests
python bench/run.py bench/data/test-round2.jsonl
```
