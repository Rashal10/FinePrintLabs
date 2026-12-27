# ClicNotes

Fine-tuning **LLaMA 3 8B Instruct** for clinical note summarization using **QLoRA** (4-bit quantization + LoRA). The goal is to turn verbose discharge notes into structured summaries.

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
| Base Model  | LLaMA 3 8B (Meta-Llama-3-8B-Instruct)     |
| Fine-tuning | QLoRA via PEFT + bitsandbytes (4-bit NF4) |
| Training    | SFTTrainer from TRL                       |
| Metrics     | ROUGE-1/2/L, METEOR                       |

## Setup

Needs Python 3.10+, a CUDA build of PyTorch 2.1+, and [access to LLaMA 3](https://huggingface.co/meta-llama/Meta-Llama-3-8B-Instruct) on Hugging Face.

```bash
cd ClicNotes
pip install -r requirements.txt
cp .env.example .env   # then add your HF_TOKEN
```

The Hugging Face libraries are pinned because the trainer relies on APIs that later `trl` releases removed. Use a separate virtual environment.

**GPU memory:** the weights alone are estimated to need about 7.7GB during training setup, before adapters, optimizer state and activations. Expect 6GB cards to run out of memory; 12GB or more is a safer starting point. This is an estimate, not a measurement.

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
ClicNotes/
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

## Known limitations

- **Training targets are extracts, not real summaries.** They are cut from the input note, so the model learns to copy. The Asclepius dataset has a `Summarization` task with written answers that the loader does not use yet.
- **Long notes can lose their summary.** The summary comes last in the prompt, so truncation at the maximum sequence length removes it first.
- **Section parsing is approximate.** Short headers match inside other words: "Blood type:" is read as a physical exam (`pe:`).
- **Splits are not grouped by patient**, so MIMIC-III notes from one patient can appear in both training and validation.
- **ROUGE and METEOR do not measure clinical correctness.** A summary with a wrong dose can still score well.
