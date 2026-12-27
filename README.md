# FactLocker

**Find the catch before you sign.** FactLocker reads leases, contracts and official letters, and checks whether a summary changed the facts. Part of [FinePrintLabs](#the-other-project).

AI can rewrite a letter in plain words. Almost nothing tells you **whether it quietly changed a deadline, an amount or a "not"**. That is the problem it started from.

## The parts

| Folder | What it is |
|---|---|
| [`factlocker/`](factlocker/) | The checker: plain Python, no AI model |
| [`web/`](web/) | The website, which runs the checker in your browser |
| [`rewriter/`](rewriter/) | A model that rewrites legal text in plain words (not trained yet) |
| [`bench/`](bench/) | Accuracy tests, their data and results |

## The checker: did the rewrite change the facts?

Give it an original and a rewrite from any AI or person. It lists which amounts, dates, periods and rules were kept, changed, dropped or invented. It is plain Python with fixed rules and no AI model, so it runs inside a web page and your text never leaves your device.

**The website** ([`web/`](web/)) is for anyone with a lease, contract or official letter:

- **Read a document:** open a PDF, Word file, photo or scan. The most urgent deadline comes first, then clauses to watch out for, a receipt of what it costs, and a checklist of duties
- **Write back:** ready letters to cancel, ask for more time to pay, disagree, or ask questions before signing. They are fixed templates filled from the document; you check and send them
- **Compare versions:** every changed amount, date and rule between two versions
- **Check a summary:** mistakes marked in both texts
- **Accuracy:** all test results, including every miss, and a game where you try to fool it

![FactLocker home page](web/src/share.png)

After the first visit it also works offline and can be installed like an app. Photos are read on the device too.

**How well it finds clauses.** Lawyers marked the important clauses in the [CUAD](https://www.atticusprojectai.org/cuad) contracts (CC BY 4.0). On 98 it had not been tuned on, it found 91 of the 119 we looked for:

| Clause | Found |
|---|---|
| How the contract is renewed or extended | 16 of 25 |
| The deadline to stop a renewal | 13 of 15 |
| Ending it early without a reason | 24 of 28 |
| Limits on what they owe you | 31 of 40 |
| Penalties and termination fees | 7 of 11 |

It also marks too much: where the lawyers marked no such clause, it still pointed at something 152 of 371 times. Most of those counts come from the two rows where any deadline counts as a match. These are business contracts. Leases, letters, costs and photo reading have not been measured on real documents.

**How well it checks a summary.** We planted errors in good rewrites of US federal regulations it had not seen:

| | Test 1 | Test 2 | Our bar | |
|---|---|---|---|---|
| Changed amounts, dates, periods and percentages caught | 52 of 52 | 63 of 63 | 95% | Passed |
| Good rewrites with a false alarm on a value | 9.7% | 7.1% | 10% | Passed |
| A wrong "not" caught | 65% | 59% | 95% | **Failed** |
| "At least" / "at most" flips caught | 8 of 18 | 10 of 17 | 95% | **Failed** |

Checks on "must", "may" and "not" are therefore labelled experimental in the tool. An AI wrote both the rules and the test rewrites, and no person has checked the pairs yet. [Full results and limits](factlocker/README.md).

This is a beta. It is information, not legal advice.

### Run the website on your computer

```bash
python web/build.py
python -m http.server 8000 --directory web/dist
```

Then open http://localhost:8000. The first build downloads about 21 MB. No GPU or server is needed, also after publishing. The site uses Pyodide, PDF.js, Tesseract, Schibsted Grotesk and Source Serif 4; their licences are published with it in `vendor/`.

### Publish it

It is hosted free on GitHub Pages and only changes when you start the publish step by hand. GitHub shows that step only if this branch is the default one.

1. **Settings > General > Default branch:** choose `factlocker` (once).
2. **Settings > Pages > Source:** choose **GitHub Actions** (once).
3. **Actions > Publish website > Run workflow**, on the `factlocker` branch.

The site's address follows the repository's name, so rename the repository before you publish.

## The rewriter

[`rewriter/`](rewriter/) fine-tunes FLAN-T5 to put legal and government text in plain words, and uses the checker to measure whether the facts survive. It was called AmbiGov before. It is **unfinished**: the training code runs and is tested on a tiny model, but it has not been trained at full size, so there are no results yet. It needs PyTorch, and a GPU for real training.

## Test

```bash
pip install -e "./factlocker[test]" && pytest factlocker/tests
cd rewriter && pip install -r requirements.txt && python -m pytest tests
```

## The other project

[TLDRx](../../tree/tldrx), on the `tldrx` branch, summarizes clinical notes. It is research code with its own README.
