# FactLocker

**Find the catch before you sign.**

### [factlocker.vercel.app](https://factlocker.vercel.app)

[![FactLocker home page](web/src/share.png)](https://factlocker.vercel.app)

Contracts hide the parts that cost you money. Open a lease, a contract or an official letter, and FactLocker shows you the deadlines, the fees and the clauses to watch out for.

- **Read** a PDF, Word file, photo or scan
- **Write back** with a ready letter to cancel, ask for more time or disagree
- **Compare** two versions of a contract and see what changed
- **Check** whether a summary got the facts right

Everything runs in your browser. Your document never leaves your device, there is no account, and it works offline after the first use.

## Run it

You need Python and nothing else.

```bash
git clone -b factlocker https://github.com/Rashal10/FinePrintLabs.git
cd FinePrintLabs
python web/build.py
python -m http.server 8000 --directory web/dist
```

Then open http://localhost:8000.

## What's inside

| Folder | |
|---|---|
| [`web`](web) | The website |
| [`factlocker`](factlocker) | The rules that read a document. Plain Python, also works as a command: `factlocker traps contract.txt` |
| [`rewriter`](rewriter) | An experiment: training a model to put legal text in plain words. Not trained yet |

Run the tests with `pip install -e "./factlocker[test]"` and then `pytest factlocker/tests`.

## Good to know

This is a beta. It reads English only and it can miss things, especially a changed "must", "may" or "not". The rules were written with AI help and haven't been tried on many real contracts yet. It gives you information, not legal advice.

---

Also from [FinePrintLabs](https://github.com/Rashal10/FinePrintLabs): [TLDRx](https://tldrx-sigma.vercel.app), which shows how one wrong word in a medical summary can change a dose.
