# TLDRx

**TL;DR for clinical notes.** Part of [FinePrintLabs](#the-other-project). It was called ClicNotes before.

**[Try the website](https://rashal10.github.io/FinePrintLabs/tldrx/)**: hold an X-ray over a summary and see what the doctor's note really says.

[![TLDRx home page](web/share.png)](https://rashal10.github.io/FinePrintLabs/tldrx/)

This branch has two parts:

| Part | What it is |
|---|---|
| [`web/`](web/) | The website: a demo with made-up patients, and a checker that compares a summary with its note |
| Everything else | The code that trains a model to write summaries (not trained yet) |

## The website

It's plain HTML, CSS and JavaScript with nothing to build. Everything runs in the browser, and nothing typed is sent or saved.

```bash
python -m http.server 8001 --directory web   # then open http://localhost:8001
```

[`web/check.js`](web/check.js) uses fixed rules, not a model. It compares medicines (dose, how often, how long, started or stopped), allergies, left and right, follow-up times, a few findings and other numbers.

**How well it works.** The rules were frozen in Git, then scored once on 10 new made-up notes with one planted mistake at a time:

| | Result |
|---|---|
| Planted mistakes caught | 49 of 58 |
| Correct summaries wrongly questioned | 4 of 10 |
| Usual word score (ROUGE-1) for a typical wrong summary | 96 out of 100 |

An AI wrote the rules, the notes and the mistakes, and it has **never been tried on real notes**. Don't use it for real patients.

```bash
npm test                 # the checker's tests, needs Node 22 or newer
node checks/score.js     # the score above
```

The site is published by the workflow on the `main` branch. Its fonts are Atkinson Hyperlegible Next and Mono, made so similar letters and digits are hard to confuse ([licence](web/fonts/)).

## The summary writer

Fine-tuning a small open model (**Qwen3 1.7B** by default) for clinical note summarization using **QLoRA** (4-bit quantization + LoRA). The goal is to turn verbose discharge notes into structured summaries.

> **Status: work in progress.** No trained model or reproduced results yet. Research code only, not for clinical use. See [Known limitations](#known-limitations).

## Features

- **Clinical NLP** — Prompts for chief complaint, hospital course, diagnoses, and follow-up plan
- **Memory Efficient** — 4-bit quantization via bitsandbytes, with gradient checkpointing
- **Multiple Datasets** — Supports Asclepius (open), MIMIC-III (credentialed), or custom data
- **Configurable** — Python dataclass presets for model, training, and LoRA hyperparameters

## Example

An illustration of the intended format, not model output:

**Input:** *65-year-old male with HTN, DM2 presents with chest pain. Troponin 2.5. Underwent cardiac cath showing 90% LAD stenosis, s/p DES placement. Discharge on DAPT, statin, beta-blocker...*

**Output:**
> **Chief Complaint:** Chest pain  
> **Hospital Course:** NSTEMI, treated with PCI/DES to LAD  
> **Discharge:** Stable, cardiology follow-up in 2 weeks


## Tech Stack

| Components  | Implementation                            |
|-------------|-------------------------------------------|
| Base Model  | Qwen3 1.7B (Apache 2.0), or another chat model with `--model_name` |
| Fine-tuning | QLoRA via PEFT + bitsandbytes (4-bit NF4) |
| Training    | SFTTrainer from TRL                       |
| Metrics     | ROUGE-1/2/L, METEOR                       |

## Setup

Needs Python 3.10+ and a CUDA build of PyTorch 2.8+. Use a virtual environment.

```bash
pip install -r requirements.txt
```

The default model needs no account. For a gated model such as LLaMA 3, copy `.env.example` to `.env` and add your `HF_TOKEN`. If you share a model built on LLaMA 3, its licence has naming and attribution rules.

**GPU memory has not been measured yet.** If you run out, lower `--max_seq_length` or `--batch_size`.

## Data Options

```bash
# Open-access (auto-downloads; stops with an error if the download fails)
python scripts/train.py --use_asclepius

# MIMIC-III (requires PhysioNet credentials)  
python scripts/train.py --data_path path/to/NOTEEVENTS.csv

# Pipeline testing (two synthetic notes, repeated)
python scripts/train.py --use_sample_data
```

## Training

```bash
python scripts/train.py \
    --use_asclepius \
    --epochs 3 \
    --batch_size 2 \
    --lora_r 64 \
    --max_samples 5000
```

`--config` picks a preset, and any flag you pass overrides it:

| Preset          | Epochs | Max samples | Max sequence length | Gradient accumulation |
|-----------------|--------|-------------|---------------------|-----------------------|
| `default`       | 3      | all         | 1024                | 8                     |
| `debug`         | 1      | 100         | 1024                | 8                     |
| `full_training` | 5      | all         | 2048                | 16                    |

## Evaluation

```bash
# Your own CSV with "text" and "summary" columns
python scripts/evaluate.py --model_path outputs/final_model --test_data path/to/test.csv

# Smoke test only: these are the same notes as the training sample
python scripts/evaluate.py --model_path outputs/final_model --use_sample_data
```

## Tests

```bash
python -m pytest tests
```

## Project Structure

```
./
├── scripts/          # train.py, evaluate.py, demo.py
├── config/           # TrainingConfig, ModelConfig presets
├── data/             # Loaders for Asclepius, MIMIC-III
├── model/            # QLoRA/PEFT model setup
├── training/         # SFTTrainer wrapper
├── evaluation/       # ROUGE, METEOR scoring
├── inference/        # Summarization pipeline
├── tests/            # Presets, data loading, tiny training run
├── README.md
└── requirements.txt
```

## How the data is prepared

- **Asclepius:** only the `Summarization` task is used, with its written answers as targets. Its licence is CC BY-NC-SA 4.0, so treat any model trained on it as non-commercial.
- **MIMIC-III:** the hospital course, assessment and discharge diagnosis become the target and are **removed from the note**, so the model cannot just copy them.
- **Identifiers** such as dates, phone numbers and record numbers are masked in both the note and the summary. This is not certified de-identification.
- **Splits are by patient**, so nobody is in both training and validation.
- **Long notes are shortened in the middle** to fit, and the number shortened is logged. Summaries are never cut: if one is too long, the pair is left out.
- **Output is deterministic.** Sampling and repetition penalties are off, because both can change a number.

## Known limitations

- **Never trained at full size.** Tests run the real pipeline on a tiny random model on a CPU. 4-bit loading and GPU training are untested.
- **MIMIC-III targets are the author's own sections**, not purpose-written summaries. They may mention things that are not in the rest of the note, which can teach the model to make things up.
- **ROUGE and METEOR do not measure clinical correctness.** A summary with a tenfold warfarin dose still scored 90.9 on ROUGE-1. The website's checker looks for this, but the training code doesn't use it yet.
- **At the default length of 1024 tokens, many notes will be shortened.** Check the count in the log.

## The other project

[FactLocker](../../tree/factlocker), on the `factlocker` branch, finds the catch in leases, contracts and official letters. It has its own README and website.
