#!/usr/bin/env python
"""Evaluation script for clinical summarization using ROUGE and METEOR."""

import argparse
import logging
import sys
from pathlib import Path

import pandas as pd
from dotenv import load_dotenv

sys.path.insert(0, str(Path(__file__).parent.parent))

from config.model_config import get_model_config
from data.dataset import create_sample_data
from evaluation.evaluate import evaluate_model
from evaluation.metrics import format_metrics_report

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")


def parse_args():
    parser = argparse.ArgumentParser(description="Evaluate clinical summarization model")
    parser.add_argument("--model_path", type=str, required=True, help="Path to the fine-tuned model")
    parser.add_argument("--model_name", type=str, default=None, help="Base model it was trained from")
    data = parser.add_mutually_exclusive_group(required=True)
    data.add_argument("--test_data", type=str, help='CSV file with "text" and "summary" columns')
    data.add_argument("--use_sample_data", action="store_true", help="Use synthetic sample data for testing")
    parser.add_argument(
        "--output_dir", type=str, default="results/", help="Directory to save evaluation results"
    )
    parser.add_argument("--max_samples", type=int, default=None, help="Maximum number of samples to evaluate")
    return parser.parse_args()


def main():
    load_dotenv()
    args = parse_args()
    test_data = (
        create_sample_data(args.max_samples or 20) if args.use_sample_data else pd.read_csv(args.test_data)
    )
    model_config = get_model_config("default")
    model_config.model_name = args.model_name or model_config.model_name

    metrics, results = evaluate_model(
        args.model_path, test_data, args.output_dir, args.max_samples, model_config
    )
    print("\n" + format_metrics_report(metrics))
    for i, row in results.head(3).iterrows():
        print(f"\n--- Sample {i + 1} ---")
        print(f"Clinical note (start): {row['clinical_note'][:200]}...")
        print(f"\nReference: {row['reference_summary'][:300]}...")
        print(f"\nGenerated: {row['generated_summary'][:300]}...")


if __name__ == "__main__":
    main()
