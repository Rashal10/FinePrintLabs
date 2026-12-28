# TLDRx

**One wrong word can change a dose.**

### [tldrx-sigma.vercel.app](https://tldrx-sigma.vercel.app)

[![TLDRx home page](web/share.png)](https://tldrx-sigma.vercel.app)

A medical summary can read perfectly and still say 50 mg where the doctor wrote 5 mg. Hold the X-ray over a summary and see what the note really says, or change a word yourself and try to fool the checker.

All the patients are made up. Everything runs in your browser, and nothing you type is sent or saved.

## How good is the checker?

It uses fixed rules, not a model. I tested it once on 10 new made-up notes:

- It caught **49 of 58** planted mistakes
- It wrongly questioned **4 of 10** correct summaries

The rules, notes and mistakes were written with AI help, and it has never been tried on real notes. **Don't use it for real patients.**

## Run it

There is nothing to build.

```bash
git clone -b tldrx https://github.com/Rashal10/FinePrintLabs.git
cd FinePrintLabs
python -m http.server 8001 --directory web
```

Then open http://localhost:8001. With Node 22 or newer, `npm test` runs the tests and `node checks/score.js` repeats the score above.

## The model

The other folders hold the code to train a small open model (Qwen3 1.7B, with QLoRA) to write these summaries. It works on a tiny test model, but the real one **isn't trained yet**.

You need Python 3.10 or newer, and an NVIDIA GPU for real training.

```bash
pip install -r requirements.txt
python scripts/train.py --use_sample_data        # two made-up notes, repeated
python scripts/train.py --use_asclepius          # open dataset, non-commercial licence
python scripts/train.py --data_path NOTEEVENTS.csv   # MIMIC-III, needs PhysioNet access
python scripts/evaluate.py --model_path outputs/final_model --test_data test.csv
python -m pytest tests
```

Only gated models such as LLaMA 3 need a token: copy `.env.example` to `.env` and add yours.

---

Also from [FinePrintLabs](https://github.com/Rashal10/FinePrintLabs): [FactLocker](https://factlocker.vercel.app), which finds the catch in a contract before you sign.
