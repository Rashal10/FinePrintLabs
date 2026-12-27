# FinePrintLabs

Two projects about the same problem: long documents hide the things that matter. Each one has its own branch with its own code and README.

| Project | What it does | Status |
|---|---|---|
| **[FactLocker](../../tree/factlocker)** | Finds the catch in leases, contracts and official letters, and checks whether a summary changed the facts | Working website, beta |
| **[TLDRx](../../tree/tldrx)** | Summarizes clinical notes with a small fine-tuned model | Research code, not trained yet. Never use it for real patients |

## FactLocker

Open a contract, a letter or a photo of one. It shows the deadlines, the costs and the clauses to watch out for. It runs in your browser, so your document never leaves your device.

**[Open the website](https://rashal10.github.io/FinePrintLabs/)** · [Code and accuracy results](../../tree/factlocker)

[![FactLocker home page](https://raw.githubusercontent.com/Rashal10/FinePrintLabs/factlocker/web/src/share.png)](https://rashal10.github.io/FinePrintLabs/)

This is information, not legal advice.

## TLDRx

"TL;DR" plus "Rx". It trains a small open model to turn long discharge notes into short, structured summaries.

[Code and README](../../tree/tldrx)

## Get the code

This branch is only the front page. Download the project you want:

```bash
git clone -b factlocker https://github.com/Rashal10/FinePrintLabs.git
git clone -b tldrx https://github.com/Rashal10/FinePrintLabs.git
```
