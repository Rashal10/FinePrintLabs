# FinePrintLabs

Two projects about the same problem: long documents hide the things that matter. Each one has its own branch with its own code and README.

| Project | What it does | Status |
|---|---|---|
| **[FactLocker](../../tree/factlocker)** | Finds the catch in leases, contracts and official letters, and checks whether a summary changed the facts | Working website, beta |
| **[TLDRx](../../tree/tldrx)** | Shows how one wrong word in a medical summary can change a dose, and catches many of those mistakes | Working demo with made-up patients. Never use it for real patients |

## FactLocker

Open a contract, a letter or a photo of one. It shows the deadlines, the costs and the clauses to watch out for. It runs in your browser, so your document never leaves your device.

**[Open the website](https://rashal10.github.io/FinePrintLabs/)** · [Code and accuracy results](../../tree/factlocker)

[![FactLocker home page](https://raw.githubusercontent.com/Rashal10/FinePrintLabs/factlocker/web/src/share.png)](https://rashal10.github.io/FinePrintLabs/)

This is information, not legal advice.

## TLDRx

"TL;DR" plus "Rx". Hold an X-ray over a medical summary and see what the doctor's note really says. The branch also has the training code for a model that writes such summaries. That model isn't trained yet.

**[Open the website](https://rashal10.github.io/FinePrintLabs/tldrx/)** · [Code and test results](../../tree/tldrx)

[![TLDRx home page](https://raw.githubusercontent.com/Rashal10/FinePrintLabs/tldrx/web/share.png)](https://rashal10.github.io/FinePrintLabs/tldrx/)

## Get the code

This branch is only the front page. Download the project you want:

```bash
git clone -b factlocker https://github.com/Rashal10/FinePrintLabs.git
git clone -b tldrx https://github.com/Rashal10/FinePrintLabs.git
```
