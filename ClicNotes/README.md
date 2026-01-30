# ClicNotes

Fine-tuned **LLaMA 3 8B** for clinical note summarization using **QLoRA** (4-bit quantization + LoRA). Transforms verbose discharge notes into structured summaries—runs on consumer GPUs with 6GB VRAM.

## Features

- **Clinical NLP** — Extracts chief complaints, hospital course, and discharge plans from raw notes
- **Memory Efficient** — 4-bit quantization via bitsandbytes, trains on RTX 3060-class GPUs
- **Multiple Datasets** — Supports Asclepius (open), MIMIC-III (credentialed), or custom data
- **Configurable** — YAML-based configs for model, training, and LoRA hyperparameters

## Example

**Input:** *65-year-old male with HTN, DM2 presents with chest pain. Troponin 2.5. Underwent cardiac cath showing 90% LAD stenosis, s/p DES placement. Discharge on DAPT, statin, beta-blocker...*

**Output:**
> **Chief Complaint:** Chest pain  
> **Hospital Course:** NSTEMI, treated with PCI/DES to LAD  
> **Discharge:** Stable, cardiology follow-up in 2 weeks


## Tech Stack

| Components  | Implementation                            |
|-------------|-------------------------------------------|
| Base Model  | LLaMA 3 8B (meta-llama/Meta-Llama-3-8B)   |
| Fine-tuning | QLoRA via PEFT + bitsandbytes (4-bit NF4) |
| Training    | SFTTrainer from TRL                       |
| Metrics     | ROUGE-1/2/L, METEOR                       |

**Requirements:** Python 3.10+, PyTorch 2.1+, CUDA 12.1+, 6GB VRAM, 16GB RAM

## Data Options

```bash
# Open-access (auto-downloads)
python scripts/train.py --use_asclepius

# MIMIC-III (requires PhysioNet credentials)  
python scripts/train.py --data_path path/to/NOTEEVENTS.csv

# Pipeline testing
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

Training time: ~2-4 hours depending on GPU and dataset size.

## Evaluation

```bash
python scripts/evaluate.py --model_path outputs/final_model --use_sample_data
```

## Project Structure

```
ClicNotes/
├── scripts/          # train.py, evaluate.py, demo.py
├── config/           # TrainingConfig, ModelConfig (YAML)
├── data/             # Loaders for Asclepius, MIMIC-III
├── model/            # QLoRA/PEFT model setup
├── training/         # SFTTrainer wrapper
├── evaluation/       # ROUGE, METEOR scoring
├── inference/        # Summarization pipeline
├── README.md
└── requirements.txt
```
