"""Evaluation pipeline for clinical summarization models."""

import json
import logging
from pathlib import Path
from typing import Dict, Optional, Tuple

import pandas as pd
from tqdm import tqdm

from config.model_config import ModelConfig
from inference.summarizer import ClinicalSummarizer

from .metrics import compute_all_metrics

logger = logging.getLogger(__name__)


def evaluate_model(
    model_path: str,
    test_data: pd.DataFrame,
    output_dir: str = "results/",
    max_samples: Optional[int] = None,
    model_config: Optional[ModelConfig] = None,
) -> Tuple[Dict, pd.DataFrame]:
    """Summarize each note exactly as at inference time, score the results and save them."""
    if max_samples and len(test_data) > max_samples:
        test_data = test_data.sample(n=max_samples, random_state=42)

    summarizer = ClinicalSummarizer(model_path, model_config)
    predictions = [summarizer.summarize(note) for note in tqdm(test_data["text"], desc="Generating")]
    references = test_data["summary"].tolist()
    metrics = compute_all_metrics(predictions, references)
    metrics["notes_shortened"] = summarizer.n_shortened

    results = pd.DataFrame({
        "clinical_note": test_data["text"].tolist(),
        "reference_summary": references,
        "generated_summary": predictions,
    })
    output = Path(output_dir)
    output.mkdir(parents=True, exist_ok=True)
    (output / "metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    results.to_csv(output / "predictions.csv", index=False)
    logger.info(f"Results saved to {output}")
    return metrics, results
