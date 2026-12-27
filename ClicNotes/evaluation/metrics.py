"""Evaluation metrics for summarization: ROUGE and METEOR.

Neither measures clinical correctness. A summary with a wrong dose can still score well.
"""

from typing import Dict, List

import nltk
import numpy as np
from nltk.tokenize import word_tokenize
from nltk.translate.meteor_score import meteor_score
from rouge_score import rouge_scorer

ROUGE_TYPES = ["rouge1", "rouge2", "rougeL"]


def _check(predictions: List[str], references: List[str]) -> None:
    if len(predictions) != len(references):
        raise ValueError(f"{len(predictions)} predictions but {len(references)} references")
    if not references:
        raise ValueError("Nothing to score")
    if any(not str(r).strip() for r in references):
        raise ValueError("Some reference summaries are blank")


def ensure_nltk_data():
    """Download required NLTK data if missing."""
    for path, name in (("tokenizers/punkt_tab", "punkt_tab"), ("corpora/wordnet.zip", "wordnet")):
        try:
            nltk.data.find(path)
        except LookupError:
            nltk.download(name, quiet=True)


def compute_rouge(predictions: List[str], references: List[str]) -> Dict[str, float]:
    """ROUGE-1, ROUGE-2 and ROUGE-L, from 0 to 100. A blank prediction scores 0."""
    _check(predictions, references)
    scorer = rouge_scorer.RougeScorer(ROUGE_TYPES, use_stemmer=True)
    results = [scorer.score(ref, pred) for pred, ref in zip(predictions, references)]
    out = {}
    for name in ROUGE_TYPES:
        out[f"{name}_precision"] = float(np.mean([r[name].precision for r in results])) * 100
        out[f"{name}_recall"] = float(np.mean([r[name].recall for r in results])) * 100
        out[f"{name}_f1"] = float(np.mean([r[name].fmeasure for r in results])) * 100
    return out


def compute_meteor(predictions: List[str], references: List[str]) -> Dict[str, float]:
    """METEOR, from 0 to 100. A blank prediction scores 0."""
    _check(predictions, references)
    ensure_nltk_data()
    scores = [
        meteor_score([word_tokenize(ref.lower())], word_tokenize(pred.lower())) if pred.strip() else 0.0
        for pred, ref in zip(predictions, references)
    ]
    return {"meteor": float(np.mean(scores)) * 100, "meteor_std": float(np.std(scores)) * 100}


def compute_all_metrics(predictions: List[str], references: List[str]) -> Dict[str, float]:
    return {
        "samples": len(references),
        "blank_predictions": sum(not p.strip() for p in predictions),
        **compute_rouge(predictions, references),
        **compute_meteor(predictions, references),
    }


def format_metrics_report(metrics: Dict[str, float]) -> str:
    return "\n".join([
        "=" * 50,
        "EVALUATION METRICS REPORT",
        "=" * 50,
        f"Samples:           {metrics['samples']}",
        f"Blank outputs:     {metrics['blank_predictions']}",
        f"ROUGE-1 F1:        {metrics['rouge1_f1']:.2f}",
        f"ROUGE-2 F1:        {metrics['rouge2_f1']:.2f}",
        f"ROUGE-L F1:        {metrics['rougeL_f1']:.2f}",
        f"METEOR:            {metrics['meteor']:.2f}",
        "These scores do not measure clinical correctness.",
        "=" * 50,
    ])
