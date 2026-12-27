# AmbiGov

**Document Simplification for Bureaucratic Text**

Standard text simplification optimizes for fluency. That is risky for legal and bureaucratic text, where specific elements carry binding weight: dates define deadlines, "shall" indicates obligation, "unless" establishes exceptions.

> **Status: work in progress.** The training and inference pipeline runs, but there are no reproduced results yet, and the omission penalty does not influence training. See [Known limitations](#known-limitations).

## Features

- **Critical element extraction** — regex and keyword matching for dates, legal terms and conditions
- **Section-aware weighting** — loss is scaled by section type (deadlines, obligations, ...)
- **Omission penalty** — scores how many critical elements are missing from the output
- **Preservation report** — shows which elements an output kept or lost

## Setup

```bash
cd AmbiGov
pip install -r requirements.txt
pip install -e .
```

## Usage

```bash
# Smoke test: small model, generated dummy data
python scripts/train.py --config configs/test.yaml --create-dummy

# Your own data: JSONL with "source" and "target" fields
python scripts/train.py --train-data train.jsonl --val-data val.jsonl

# Simplify text and report what was preserved
python scripts/inference.py --config configs/test.yaml --checkpoint checkpoints/best.pt \
    --input "The applicant shall submit the form no later than April 15, 2024." \
    --show-preservation

# Tests
python -m pytest
```

Use the same `--config` for inference as for training. The dummy data repeats three sentences, so it only checks that the pipeline runs.

## Loss Function

```
L_total = L_lm × w_section + α × L_omission
```

| Component  | Description                                                    |
|------------|----------------------------------------------------------------|
| L_lm       | Standard cross-entropy, ignoring padding                       |
| w_section  | Section weight (deadlines: 2.0, general: 0.8)                  |
| L_omission | Penalty for missing dates, terms and conditions (no gradient)  |
| α          | Omission weight (default: 0.3)                                 |

## Critical Elements

| Category    | Examples                           | Why It Matters                |
|-------------|------------------------------------|-------------------------------|
| Dates       | "April 15, 2024", "within 30 days" | Deadlines are legally binding |
| Legal Terms | shall, must, notwithstanding       | Indicate obligation level     |
| Conditions  | if, unless, provided that          | Define exceptions and scope   |

## Example

A hand-written pair from the [sample documents](examples/sample_documents/), showing the goal rather than model output:

**Before:**
> The applicant shall submit Form 1040-EZ no later than April 15, 2024, unless a valid extension has been filed pursuant to Section 6081.

**After:**
> Submit Form 1040-EZ by April 15, 2024. You can file for an extension under Section 6081.

## Known limitations

- **The omission penalty does not train the model.** It is computed from decoded text, so it has no gradient. Changing α changes the reported loss, and so which checkpoint is saved as `best`, but not the weights learned.
- **Element recall compares exact wording.** Rewriting "no later than" as "by" counts as a loss, so good simplifications score low: the five hand-written sample targets score 13.8% overall.
- **Some errors are not detected.** Money, percentages, form numbers and section references are not extracted, and negation is not checked.
- **Section types come from substring matching**, so "feedback" matches "fee" and "baby" matches "by".
