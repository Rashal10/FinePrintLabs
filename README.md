# LanguageSystemsLab

Independent research exploring **constraint-aware language model fine-tuning** for high-stakes text, where dropping one date, dose or condition can make a fluent summary useless.

Both projects are **work in progress**. The code is here to train and experiment with, but there are no reproduced results yet. Each project's README lists what works and what doesn't.

---

## Research Projects

### [ClicNotes](ClicNotes/) — Clinical Summarization with QLoRA

Discharge notes in EHR systems are unstructured and verbose, creating cognitive burden for downstream clinicians. This project fine-tunes LLaMA 3 8B Instruct for structured clinical summarization.

- **QLoRA** — 4-bit NF4 quantization with LoRA adapters, via PEFT and bitsandbytes
- **TRL SFTTrainer** — supervised fine-tuning with gradient checkpointing, with loss computed only on the summary
- **Data loaders** — Asclepius (open), MIMIC-III (credentialed) and a small synthetic sample
- **Evaluation** — ROUGE-1/2/L and METEOR

### [AmbiGov](AmbiGov/) — Simplifying Legal and Bureaucratic Text

Text simplification models are usually optimized for fluency, and can drop the elements that matter most: dates that set deadlines, modal verbs that signal obligation, and clauses that create exceptions.

- **Critical element extraction** — pattern matching for dates, legal terms and conditional markers
- **Section-aware weighting** — loss scaled by section type (deadlines > general text)
- **Omission penalty** — a score for elements missing from the output. It is reported in the loss but does not influence training yet
- **T5/BART** — encoder-decoder models from Hugging Face

---

## Methods & Tools

| Area         | Stack                                             |
|--------------|---------------------------------------------------|
| Models       | LLaMA 3 8B Instruct, FLAN-T5 (BART-compatible)    |
| Fine-tuning  | QLoRA, PEFT, bitsandbytes, TRL (SFTTrainer)       |
| Evaluation   | ROUGE-1/2/L, METEOR, custom element recall        |

The two projects need different library versions, so use a separate virtual environment for each.

---

*Developed independently as part of ongoing work in applied NLP for specialized domains.*
