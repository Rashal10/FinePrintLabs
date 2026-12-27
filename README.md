# FactLocker

**Find the catch before you sign.** FactLocker reads leases, contracts and official letters, and checks whether a summary changed the facts. Part of [FinePrintLabs](#the-other-project).

AI can rewrite a letter in plain words. Almost nothing tells you **whether it quietly changed a deadline, an amount or a "not"**. That is the problem it started from.

## The parts

| Folder | What it is |
|---|---|
| [`factlocker/`](factlocker/) | The checker: plain Python, no AI model |
| [`web/`](web/) | The website, which runs the checker in your browser |
| [`rewriter/`](rewriter/) | A model that rewrites legal text in plain words (not trained yet) |

## The checker: did the rewrite change the facts?

Give it an original and a rewrite from any AI or person. It lists which amounts, dates, periods and rules were kept, changed, dropped or invented. It is plain Python with fixed rules and no AI model, so it runs inside a web page and your text never leaves your device.

**The website** ([`web/`](web/)) is for anyone with a lease, contract or official letter:

- **Read a document:** open a PDF, Word file, photo or scan. The most urgent deadline comes first, then clauses to watch out for, a receipt of what it costs, and a checklist of duties
- **Write back:** ready letters to cancel, ask for more time to pay, disagree, or ask questions before signing. They are fixed templates filled from the document; you check and send them
- **Compare versions:** every changed amount, date and rule between two versions
- **Check a summary:** mistakes marked in both texts

![FactLocker home page](web/src/share.png)

After the first visit it also works offline and can be installed like an app. Photos are read on the device too.

It can miss clauses and it sometimes marks harmless ones. Checks on "must", "may" and "not" are often wrong, so the tool labels them experimental. An AI wrote the rules, and they have not been tried on many real leases or letters.

This is a beta. It is information, not legal advice.

### Run the website on your computer

```bash
python web/build.py
python -m http.server 8000 --directory web/dist
```

Then open http://localhost:8000. The first build downloads about 21 MB. No GPU or server is needed, also after publishing. The site uses Pyodide, PDF.js, Tesseract, Schibsted Grotesk and Source Serif 4; their licences are published with it in `vendor/`.

### Put it online

The site is hosted on [Vercel](https://vercel.com). [`vercel.json`](vercel.json) tells it how to build, so there is nothing to fill in. In the Vercel project, set **Settings > Environments > Production > Branch Tracking** to `factlocker`. After that, every push to this branch updates the live site.

## The rewriter

[`rewriter/`](rewriter/) fine-tunes FLAN-T5 to put legal and government text in plain words, and uses the checker to measure whether the facts survive. It was called AmbiGov before. It is **unfinished**: the training code runs and is tested on a tiny model, but it has not been trained at full size, so there are no results yet. It needs PyTorch, and a GPU for real training.

## Test

```bash
pip install -e "./factlocker[test]" && pytest factlocker/tests
cd rewriter && pip install -r requirements.txt && python -m pytest tests
```

## The other project

[TLDRx](../../tree/tldrx), on the `tldrx` branch, summarizes clinical notes. It is research code with its own README.
