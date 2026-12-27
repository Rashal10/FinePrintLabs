# FactLocker rewriter

**Document Simplification for Bureaucratic Text**

Standard text simplification optimizes for fluency. That is risky for legal and bureaucratic text, where specific elements carry binding weight: dates define deadlines, "shall" indicates obligation, "unless" establishes exceptions.

This part of [FactLocker](../README.md) fine-tunes FLAN-T5 to rewrite such text, and uses the [checker](../factlocker/) to check what each rewrite kept.

> **Status: work in progress.** The pipeline runs, but there is no trained model and there are no results yet. See [Known limitations](#known-limitations).

## Features

- **Fact check on every output**: amounts, dates and periods, plus experimental checks on obligations and conditions
- **Section weighting**: mistakes in deadlines and penalties cost more in training than mistakes in general text
- **Long documents**: split at sentence ends and rewritten piece by piece, never cut off

## Setup

```bash
cd rewriter
pip install -r requirements.txt   # also installs ../factlocker
pip install -e .
```

## Usage

```bash
# Smoke test: small model, generated dummy data
python scripts/train.py --config configs/test.yaml --create-dummy

# Your own data: JSONL with "source" and "target" fields
python scripts/train.py --train-data train.jsonl --val-data val.jsonl

# Simplify a file and list facts that changed or went missing
python scripts/inference.py --config configs/test.yaml --checkpoint checkpoints/best.pt \
    --input letter.txt --check

# Tests
python -m pytest
```

Use the same `--config` for inference as for training. The dummy data repeats three sentences, so it only checks that the pipeline runs.

## Training loss

Cross-entropy for each example, multiplied by the weight of its section type (`section_weights` in the config: deadlines 2.0, general 0.8). Padding is ignored.

Earlier versions added an "omission penalty". It was calculated from generated text, so it had no gradient and taught the model nothing, while making every step generate a full output. It has been removed. Missing facts are now measured at validation instead.

## Validation metrics

| Metric | Meaning |
|---|---|
| `values_kept` | Share of amounts, dates, periods and similar that survived |
| `wording_kept` | Share of duties, permissions, "not" and conditions confirmed (experimental) |
| `facts_added_per_output` | Facts the original never had |
| `outputs_with_problems` | Share of outputs with a changed, missing or added value |
| `readability_improvement` | Drop in Flesch-Kincaid grade level |
| `compression_ratio` | Output length divided by input length |

## Example

A hand-written pair from the [sample documents](examples/sample_documents/), showing the goal rather than model output:

**Before:**
> The applicant shall submit Form 1040-EZ no later than April 15, 2024, unless a valid extension has been filed pursuant to Section 6081.

**After:**
> Submit Form 1040-EZ by April 15, 2024. You can file for an extension under Section 6081.

## Known limitations

- **No real training data is included**, and training has only been tested with a tiny random model, not real FLAN-T5 weights.
- **Training does not yet push the model to keep facts.** FactLocker measures that at validation, but the best checkpoint is still chosen by loss.
- **Pairs longer than `max_length` tokens are skipped** in training, and the count is printed. A single sentence longer than that is left unchanged when simplifying.
- **Section types come from keyword patterns** and can be wrong.
- FactLocker has its own [limits](../factlocker/README.md#limits).
