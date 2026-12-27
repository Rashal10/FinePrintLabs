# LanguageSystemsLab

AI can rewrite a letter in plain words. Almost nothing tells you **whether it quietly changed a deadline, an amount or a "not"**. This repo is about that problem.

## [FactLock](factlock/): did the rewrite change the facts?

Give it an original and a rewrite from any AI or person. It lists which amounts, dates, periods and rules were kept, changed, dropped or invented. It is plain Python with fixed rules and no AI model, so it runs inside a web page and your text never leaves your device.

**The website** ([`web/`](web/)) is for anyone with a lease, contract or official letter:

- **Read a document:** deadlines as calendar dates, clauses to watch out for, and a checklist of duties
- **Compare versions:** every changed amount, date and rule between two versions
- **Check a summary:** mistakes marked in both texts
- **Accuracy:** all test results, including every miss, and a game where you try to fool it

![FactLock home page](web/src/share.png)

**How well it works.** We planted errors in good rewrites of US federal regulations it had not seen:

| | Test 1 | Test 2 | Our bar | |
|---|---|---|---|---|
| Changed amounts, dates, periods and percentages caught | 52 of 52 | 63 of 63 | 95% | Passed |
| Good rewrites with a false alarm on a value | 9.7% | 7.1% | 10% | Passed |
| A wrong "not" caught | 65% | 59% | 95% | **Failed** |
| "At least" / "at most" flips caught | 8 of 18 | 10 of 17 | 95% | **Failed** |

Checks on "must", "may" and "not" are therefore labelled experimental in the tool. An AI wrote both the rules and the test rewrites, and no person has checked the pairs yet. [Full results and limits](factlock/README.md).

This is a beta. It is information, not legal advice.

### Run the website on your computer

```bash
python web/build.py
python -m http.server 8000 --directory web/dist
```

Then open http://localhost:8000. The first build downloads about 14 MB. No GPU or server is needed, also after publishing. The site uses Pyodide, PDF.js, Schibsted Grotesk and Source Serif 4; their licences are published with it in `vendor/`.

### Publish it

It is hosted free on GitHub Pages and only changes when you start the publish step by hand.

1. In the repo on GitHub: **Settings > Pages > Source: GitHub Actions** (once).
2. **Actions > Publish website > Run workflow**, on the `main` branch.

## The two model projects

Both are **unfinished**: the training code runs and is tested on tiny models, but neither has been trained at full size, so there are no model results yet.

- **[AmbiGov](AmbiGov/)** fine-tunes FLAN-T5 to put legal and government text in plain words, and uses FactLock to measure whether the facts survive.
- **[ClicNotes](ClicNotes/)** fine-tunes a small model (Qwen3 1.7B) with QLoRA to summarize clinical notes. For research only: never use it for real patients.

They need PyTorch, and a GPU for real training. See each README.

## Test

```bash
pip install -e "./factlock[test]" && pytest factlock/tests
cd AmbiGov && pip install -r requirements.txt && python -m pytest tests
cd ../ClicNotes && pip install -r requirements.txt && python -m pytest tests
```

GitHub runs all three on every push.
