"""Evaluation module for clinical summarization."""

from .metrics import compute_rouge, compute_meteor, compute_all_metrics
from .evaluate import evaluate_model, run_evaluation

__all__ = [
    "compute_rouge",
    "compute_meteor",
    "compute_all_metrics",
    "evaluate_model",
    "run_evaluation",
]
