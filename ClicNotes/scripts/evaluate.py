#!/usr/bin/env python
"""Evaluation script for clinical summarization using ROUGE and METEOR."""

import os
import sys
import argparse
from pathlib import Path
from dotenv import load_dotenv
import logging
import json

sys.path.insert(0, str(Path(__file__).parent.parent))

from evaluation.evaluate import run_evaluation, ModelEvaluator
from evaluation.metrics import compute_all_metrics, format_metrics_report
from data.dataset import create_sample_data
import pandas as pd

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger(__name__)


def parse_args():
    parser = argparse.ArgumentParser(description="Evaluate clinical summarization model")
    
    parser.add_argument("--model_path", type=str, required=True,
                        help="Path to the fine-tuned model")
    parser.add_argument("--test_data", type=str, default=None,
                        help="Path to test data CSV file")
    parser.add_argument("--use_sample_data", action="store_true",
                        help="Use synthetic sample data for testing")
    parser.add_argument("--output_dir", type=str, default="results/",
                        help="Directory to save evaluation results")
    parser.add_argument("--max_samples", type=int, default=None,
                        help="Maximum number of samples to evaluate")
    parser.add_argument("--hf_token", type=str, default=None,
                        help="HuggingFace token")
    
    return parser.parse_args()


def main():
    load_dotenv()
    args = parse_args()
    
    logger.info("=" * 60)
    logger.info("Clinical Notes Summarizer - Evaluation")
    logger.info("=" * 60)
    
    hf_token = args.hf_token or os.getenv("HF_TOKEN")
    
    # Load test data
    if args.use_sample_data:
        logger.info("Using synthetic sample data")
        test_data = create_sample_data(num_samples=args.max_samples or 20)
    elif args.test_data:
        logger.info(f"Loading test data from {args.test_data}")
        test_data = pd.read_csv(args.test_data)
    else:
        logger.error("Please provide --test_data or use --use_sample_data")
        sys.exit(1)
    
    output_path = Path(args.output_dir)
    output_path.mkdir(parents=True, exist_ok=True)
    
    evaluator = ModelEvaluator(model_path=args.model_path, hf_token=hf_token)
    
    logger.info(f"Evaluating on {len(test_data)} samples...")
    metrics, results_df = evaluator.evaluate(
        test_data=test_data,
        text_column="text",
        summary_column="summary",
        max_samples=args.max_samples,
    )
    
    # Save results
    metrics_file = output_path / "metrics.json"
    clean_metrics = {}
    for k, v in metrics.items():
        if isinstance(v, dict):
            clean_metrics[k] = {kk: float(vv) for kk, vv in v.items()}
        else:
            clean_metrics[k] = float(v) if hasattr(v, 'item') else v
    
    with open(metrics_file, "w") as f:
        json.dump(clean_metrics, f, indent=2)
    logger.info(f"Metrics saved to {metrics_file}")
    
    predictions_file = output_path / "predictions.csv"
    results_df.to_csv(predictions_file, index=False)
    logger.info(f"Predictions saved to {predictions_file}")
    
    print("\n" + format_metrics_report(metrics))
    
    # Show sample predictions
    print("\n" + "=" * 60)
    print("SAMPLE PREDICTIONS")
    print("=" * 60)
    
    for i in range(min(3, len(results_df))):
        print(f"\n--- Sample {i+1} ---")
        print(f"Clinical Note (truncated): {results_df.iloc[i]['clinical_note'][:200]}...")
        print(f"\nReference Summary: {results_df.iloc[i]['reference_summary'][:300]}...")
        print(f"\nGenerated Summary: {results_df.iloc[i]['generated_summary'][:300]}...")
        print("-" * 40)
    
    logger.info("=" * 60)
    logger.info("Evaluation Complete!")
    logger.info("=" * 60)
    
    return metrics


if __name__ == "__main__":
    main()
