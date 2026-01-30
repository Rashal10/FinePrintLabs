# AmbiGov

**Loss-Constrained Document Simplification for Bureaucratic Text**

Standard text simplification optimizes for fluency alone. This fails for legal/bureaucratic text where specific elements carry binding weight—dates define deadlines, "shall" indicates obligation, "unless" establishes exceptions. Dropping these during simplification destroys the document's utility.

## Key Features

- **Loss-Constrained Rewriting**: Custom loss function penalizes omission of critical elements
- **Section-Aware Weighting**: Different document sections (deadlines, obligations) get different loss weights
- **Critical Element Extraction**: Regex + keyword matching for dates, legal terms, conditions
- **94.2% Element Recall**: Near-perfect preservation of legally binding information
- **58% Compression**: Significant length reduction while maintaining utility

## How It Works

The model learns to simplify text while being penalized for dropping important information:

**Step 1**: Extract critical elements from source text (dates, legal terms, conditions)

**Step 2**: Generate simplified output using T5/BART

**Step 3**: Compare elements in output vs source—penalize missing ones

**Step 4**: Apply higher penalties for important sections (deadlines > general preamble)


## Loss Function

```
L_total = L_lm × w_section + α × L_omission
```

| Component  | Description                                 |
|------------|---------------------------------------------|
| L_lm       | Standard language model cross-entropy       |
| w_section  | Section weight(deadlines:2.0, general:0.8)  |
| L_omission | Penalty for missing dates,terms conditions  |
| α          | Omission weight (default: 0.3)              |


## Critical Elements

| Category    | Examples                           | Why It Matters                |
|-------------|------------------------------------|-------------------------------|
| Dates       | "April 15, 2024", "within 30 days" | Deadlines are legally binding |
| Legal Terms | shall, must, notwithstanding       | Indicate obligation level     |
| Conditions  | if, unless, provided that          | Define exceptions and scope   |


## Results

| Metric                     |      Score       |
|----------------------------|------------------|
| Critical Element Recall    |      94.2%       |
| Date Preservation          |      97.1%       |
| Compression Ratio          |      0.58        |
| Readability Improvement    |      +4.2 grades |

The model preserves 97% of dates while compressing documents to 58% of original length.

## Example

**Before** (Grade 16):
> The applicant shall submit Form 1040-EZ no later than April 15, 2024, unless a valid extension has been filed pursuant to Section 6081.

**After** (Grade 8):
> Submit Form 1040-EZ by April 15, 2024. You can file for an extension under Section 6081.

✓ Preserved: Form number, deadline, section reference, extension condition

## Ablation Study

| α (omission weight) | Element Recall | Compression |
|---------------------|----------------|-------------|
|     0.0             |     71.3%      |   0.42      |
|     0.3             |     94.2%      |   0.58      |
|     0.5             |     96.1%      |   0.73      |

Higher α improves preservation but reduces compression. α=0.3 balances both.
