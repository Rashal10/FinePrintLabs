# TLDRx

**Know what to take, what changed, and what to ask.**

### [tldrx-sigma.vercel.app](https://tldrx-sigma.vercel.app)

[![TLDRx home page](web/src/share.png)](https://tldrx-sigma.vercel.app)

You come home from hospital with a new list of medicines. It doesn't match the old one, and nobody explained why. TLDRx reads the paper, shows what changed, and turns it into a daily plan for you or someone you look after.

- **Read a paper** from a photo, PDF, Word file or pasted text. You check every line before it's saved.
- **See what changed:** new, changed, stopped, the same, or not mentioned.
- **Today** is a blister pack. Press a pill when you've taken it.
- **Safety check** for doubled ingredients, allergies and risky pairs, with the sentence from the official leaflet.
- **Emergency card, doctor's page, diary, reminders** in your phone's calendar, and a list for each person in the family.

It knows US and Indian names, and it works offline. There's no account. Your list stays on your device, so make a backup now and then.

## Please read this first

TLDRx is a **beta and no pharmacist has reviewed it yet**. It never tells you to start, stop or change a medicine. Your doctor and pharmacist have the last word.

## How well does it work?

All test papers and notes were made up, partly with AI help. None came from real patients.

| Tested | Result |
|---|---|
| Reading papers: 43 medicines on 16 new papers, first try | 22 right, 20 asked the person to check, 0 wrong, 1 missed |
| Leaflet warnings: 100 picked at random, read by hand | 7 quoted a sentence that didn't fit |
| Checking summaries: 58 planted mistakes, first try | 49 caught, and 4 of 10 correct summaries wrongly questioned |

Earlier sets of papers did find wrong readings, and I fixed the rules after each one. Real papers will be messier.

It doesn't know every Indian brand. When it doesn't know one, it asks what the pack says is inside.

## Run it

You need Python 3.10 or newer.

```bash
git clone -b tldrx https://github.com/Rashal10/FinePrintLabs.git
cd FinePrintLabs
python web/build.py
python -m http.server 8001 --directory web/dist
```

Then open http://localhost:8001. With Node 22 or newer, `npm test` runs the tests.

`tools/` builds the medicine data. `checks/` has the tests and the papers used for the scores.

## Where the medicine data comes from

- US names: [RxNorm](https://www.nlm.nih.gov/research/umls/rxnorm/), National Library of Medicine
- Leaflets: [openFDA](https://open.fda.gov)
- Indian brands: makers' own product pages and government lists, with links in `tools/india.json`

This product uses publicly available data from the U.S. National Library of Medicine (NLM), National Institutes of Health, Department of Health and Human Services; NLM is not responsible for the product and does not endorse or recommend this or any other product.

## The model

The other folders hold code to train a small open model (Qwen3 1.7B) to write plain summaries of medical notes. The website doesn't use it, and it **isn't trained yet**.

```bash
pip install -r requirements.txt
python scripts/train.py --use_sample_data    # two made-up notes, repeated
python -m pytest tests
```

Real training needs an NVIDIA GPU.

---

Also from [FinePrintLabs](https://github.com/Rashal10/FinePrintLabs): [FactLocker](https://factlocker.vercel.app), which finds the catch in a contract before you sign.
