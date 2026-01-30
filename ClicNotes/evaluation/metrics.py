"""Evaluation metrics for summarization: ROUGE and METEOR."""

import numpy as np
from typing import List, Dict
from rouge_score import rouge_scorer
import nltk
from nltk.translate.meteor_score import meteor_score
from nltk.tokenize import word_tokenize
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


def ensure_nltk_data():
    """Download required NLTK data if missing."""
    try:
        nltk.data.find('tokenizers/punkt')
    except LookupError:
        nltk.download('punkt', quiet=True)
    
    try:
        nltk.data.find('corpora/wordnet')
    except LookupError:
        nltk.download('wordnet', quiet=True)
    
    try:
        nltk.data.find('tokenizers/punkt_tab')
    except LookupError:
        nltk.download('punkt_tab', quiet=True)


def compute_rouge(predictions: List[str], references: List[str], rouge_types: List[str] = None) -> Dict[str, float]:
    """Compute ROUGE-1, ROUGE-2, and ROUGE-L scores."""
    if rouge_types is None:
        rouge_types = ["rouge1", "rouge2", "rougeL"]
    
    scorer = rouge_scorer.RougeScorer(rouge_types, use_stemmer=True)
    scores = {rtype: {"precision": [], "recall": [], "fmeasure": []} for rtype in rouge_types}
    
    for pred, ref in zip(predictions, references):
        if not pred or not ref:
            continue
        
        result = scorer.score(ref, pred)
        for rtype in rouge_types:
            scores[rtype]["precision"].append(result[rtype].precision)
            scores[rtype]["recall"].append(result[rtype].recall)
            scores[rtype]["fmeasure"].append(result[rtype].fmeasure)
    
    aggregated = {}
    for rtype in rouge_types:
        for metric in ["precision", "recall", "fmeasure"]:
            key = f"{rtype}_{metric}"
            values = scores[rtype][metric]
            aggregated[key] = np.mean(values) * 100 if values else 0.0
        aggregated[f"{rtype}_f1"] = aggregated[f"{rtype}_fmeasure"]
    
    return aggregated


def compute_meteor(predictions: List[str], references: List[str]) -> Dict[str, float]:
    """Compute METEOR score (considers synonyms and word order)."""
    ensure_nltk_data()
    scores = []
    
    for pred, ref in zip(predictions, references):
        if not pred or not ref:
            continue
        
        try:
            pred_tokens = word_tokenize(pred.lower())
            ref_tokens = word_tokenize(ref.lower())
            score = meteor_score([ref_tokens], pred_tokens)
            scores.append(score)
        except Exception as e:
            logger.warning(f"Error computing METEOR: {e}")
            continue
    
    return {
        "meteor": np.mean(scores) * 100 if scores else 0.0,
        "meteor_std": np.std(scores) * 100 if scores else 0.0,
        "meteor_samples": len(scores),
    }


def compute_all_metrics(predictions: List[str], references: List[str]) -> Dict[str, float]:
    """Compute all evaluation metrics (ROUGE and METEOR)."""
    logger.info(f"Computing metrics for {len(predictions)} samples...")
    
    rouge_scores = compute_rouge(predictions, references)
    meteor_scores = compute_meteor(predictions, references)
    
    all_metrics = {**rouge_scores, **meteor_scores}
    all_metrics["summary"] = {
        "rouge1_f1": all_metrics["rouge1_f1"],
        "rouge2_f1": all_metrics["rouge2_f1"],
        "rougeL_f1": all_metrics["rougeL_f1"],
        "meteor": all_metrics["meteor"],
    }
    
    return all_metrics


def format_metrics_report(metrics: Dict[str, float]) -> str:
    """Format metrics as a readable report."""
    return "\n".join([
        "=" * 50,
        "EVALUATION METRICS REPORT",
        "=" * 50,
        "",
        "ROUGE Scores:",
        f"  ROUGE-1 F1: {metrics.get('rouge1_f1', 0):.2f}%",
        f"  ROUGE-2 F1: {metrics.get('rouge2_f1', 0):.2f}%",
        f"  ROUGE-L F1: {metrics.get('rougeL_f1', 0):.2f}%",
        "",
        "METEOR Score:",
        f"  METEOR: {metrics.get('meteor', 0):.2f}%",
        "",
        "=" * 50,
    ])


def test_metrics():
    predictions = [
        "The patient was admitted for chest pain and underwent cardiac catheterization.",
        "Elderly female with pneumonia, treated with antibiotics and discharged stable.",
    ]
    references = [
        "Patient admitted with chest pain, had cardiac catheterization showing stenosis.",
        "78-year-old female admitted for pneumonia, completed antibiotic course, stable.",
    ]
    
    metrics = compute_all_metrics(predictions, references)
    print(format_metrics_report(metrics))
    return metrics


if __name__ == "__main__":
    test_metrics()
