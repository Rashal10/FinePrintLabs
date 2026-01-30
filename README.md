# LanguageSystemsLab

Independent research exploring **constraint-aware language model fine-tuning** for high-stakes text domains where standard approaches fail to preserve semantic fidelity.

---

## Research Projects

### ClicNotes — Clinical Summarization with Resource-Efficient Fine-tuning

Discharge notes in EHR systems are unstructured and verbose, creating cognitive burden for downstream clinicians. This project investigates **parameter-efficient fine-tuning** of LLaMA 3 8B using QLoRA (4-bit NF4 quantization + low-rank adaptation) for structured clinical summarization.

**SOTA Features:**
- **QLoRA (4-bit NF4)** — Latest quantization method enabling 8B parameter training on 6GB VRAM
- **LLaMA 3 Architecture** — Meta's most recent open-weight foundation model with improved reasoning
- **PEFT/LoRA** — Parameter-efficient fine-tuning avoiding full model weight updates
- **TRL SFTTrainer** — HuggingFace's supervised fine-tuning framework with gradient checkpointing
- **Flash Attention 2** — Memory-efficient attention for longer clinical context windows

**Technical Contributions:**
- Demonstrated effective fine-tuning on consumer-grade hardware (6GB VRAM) via aggressive quantization
- Benchmarked on Asclepius and MIMIC-III; evaluated using ROUGE-L and METEOR
- Explored prompt engineering for section-aware extraction (chief complaint, hospital course, discharge instructions)

---

### AmbiGov — Loss-Constrained Simplification for Legal Text

Text simplification models optimize fluency metrics (BLEU, SARI) but routinely drop semantically critical elements—dates defining deadlines, modal verbs indicating obligation strength, conditional clauses establishing exceptions. In legal/bureaucratic documents, such omissions invalidate utility.

**SOTA Features:**
- **Custom Composite Loss** — Novel `L = L_lm × w_section + α × L_omission` extending standard cross-entropy
- **Section-Aware Weighting** — Dynamic loss scaling based on document structure (deadlines > preamble)
- **Multi-Objective Optimization** — Jointly optimizes fluency, compression, and element preservation
- **Differentiable Element Matching** — Soft matching for gradient flow through discrete element detection
- **T5/BART Encoder-Decoder** — Transformer architectures proven for abstractive reformulation

**Technical Contributions:**
- Proposed a composite loss function with section-aware weighting
- Critical element extraction via pattern matching for dates, legal modals, and conditional markers
- Achieved **94.2% element recall** at 58% compression with +4.2 grade-level improvement

**Ablation:** Omission penalty α=0.3 optimally balances preservation vs. compression; α=0 yields only 71.3% recall.

---

## Methods & Tools

| Area         | Stack                                          |
|--------------|------------------------------------------------|
| Models       | LLaMA 3 8B, T5, BART                           |
| Fine-tuning  | QLoRA, PEFT, bitsandbytes, TRL (SFTTrainer)    |
| Evaluation   | ROUGE-1/2/L, METEOR, custom element recall     |
| Hardware     | RTX 3060 (6GB), gradient checkpointing enabled |

---

*Developed independently as part of ongoing work in applied NLP for specialized domains.*
