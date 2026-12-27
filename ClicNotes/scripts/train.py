#!/usr/bin/env python
"""Training script for clinical notes summarization with QLoRA."""

import os
import sys
import argparse
from pathlib import Path
from dotenv import load_dotenv
import logging

sys.path.insert(0, str(Path(__file__).parent.parent))

from config.training_config import TrainingConfig, get_training_config
from config.model_config import ModelConfig, get_model_config
from data.dataset import (
    load_mimic_data,
    create_summarization_pairs,
    create_train_val_split,
    create_sample_data,
    load_asclepius_dataset,
)
from training.trainer import ClinicalSummarizationTrainer
from datasets import Dataset

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s"
)
logger = logging.getLogger(__name__)


def parse_args():
    parser = argparse.ArgumentParser(
        description="Fine-tune LLaMA 3 8B for clinical summarization"
    )
    
    parser.add_argument("--data_path", type=str, default=None,
                        help="Path to MIMIC-III NOTEEVENTS.csv file")
    parser.add_argument("--use_sample_data", action="store_true",
                        help="Use synthetic sample data for testing")
    parser.add_argument("--use_asclepius", action="store_true",
                        help="Use Asclepius dataset from Hugging Face (no credentials needed)")
    parser.add_argument("--max_samples", type=int, default=None,
                        help="Maximum number of training samples (default: from --config)")
    parser.add_argument("--output_dir", type=str, default="outputs/",
                        help="Directory to save model and checkpoints")
    parser.add_argument("--epochs", type=int, default=None,
                        help="Number of training epochs (default: from --config)")
    parser.add_argument("--batch_size", type=int, default=None,
                        help="Per-device training batch size (default: from --config)")
    parser.add_argument("--learning_rate", type=float, default=None,
                        help="Learning rate (default: from --config)")
    parser.add_argument("--max_seq_length", type=int, default=None,
                        help="Maximum sequence length (default: from --config)")
    parser.add_argument("--gradient_accumulation_steps", type=int, default=None,
                        help="Gradient accumulation steps (default: from --config)")
    parser.add_argument("--model_name", type=str,
                        default="meta-llama/Meta-Llama-3-8B-Instruct",
                        help="Base model name")
    parser.add_argument("--lora_r", type=int, default=64, help="LoRA rank")
    parser.add_argument("--lora_alpha", type=int, default=128, help="LoRA alpha")
    parser.add_argument("--resume_from", type=str, default=None,
                        help="Path to checkpoint to resume from")
    parser.add_argument("--config", type=str, default="default",
                        help="Configuration preset (default, debug, full_training)")
    parser.add_argument("--hf_token", type=str, default=None,
                        help="HuggingFace token (or set HF_TOKEN env var)")
    parser.add_argument("--wandb", action="store_true",
                        help="Enable Weights & Biases logging")
    
    return parser.parse_args()


def build_training_config(args) -> TrainingConfig:
    """Start from the --config preset and override only the flags that were passed."""
    config = get_training_config(args.config)
    config.output_dir = args.output_dir
    
    overrides = {
        "num_train_epochs": args.epochs,
        "per_device_train_batch_size": args.batch_size,
        "learning_rate": args.learning_rate,
        "max_seq_length": args.max_seq_length,
        "gradient_accumulation_steps": args.gradient_accumulation_steps,
        "max_samples": args.max_samples,
    }
    for name, value in overrides.items():
        if value is not None:
            setattr(config, name, value)
    
    if args.wandb:
        config.report_to = "wandb"
    
    return config


def main():
    load_dotenv()
    args = parse_args()
    
    logger.info("=" * 60)
    logger.info("Clinical Notes Summarizer - Training")
    logger.info("=" * 60)
    
    hf_token = args.hf_token or os.getenv("HF_TOKEN")
    if not hf_token:
        logger.warning(
            "No HuggingFace token provided. Set HF_TOKEN env var or use --hf_token"
        )
    
    # Build configs from args
    training_config = build_training_config(args)
    max_samples = training_config.max_samples
    
    model_config = get_model_config("default")
    model_config.model_name = args.model_name
    model_config.lora_r = args.lora_r
    model_config.lora_alpha = args.lora_alpha
    
    # Load data based on source
    logger.info("Loading data...")
    
    if args.use_asclepius:
        logger.info("Using Asclepius Synthetic Clinical Notes (Hugging Face)")
        df = load_asclepius_dataset(max_samples=max_samples)
    elif args.use_sample_data:
        logger.info("Using synthetic sample data for testing")
        df = create_sample_data(num_samples=max_samples or 100)
    elif args.data_path:
        logger.info(f"Loading MIMIC-III data from {args.data_path}")
        df = load_mimic_data(data_path=args.data_path, max_samples=max_samples)
        df = create_summarization_pairs(df)
    else:
        logger.error("Please provide one of: --use_asclepius, --use_sample_data, or --data_path")
        sys.exit(1)
    
    train_df, val_df = create_train_val_split(df, train_ratio=0.9)
    train_dataset = Dataset.from_pandas(train_df[["text", "summary"]])
    val_dataset = Dataset.from_pandas(val_df[["text", "summary"]])
    
    logger.info(f"Training samples: {len(train_dataset)}")
    logger.info(f"Validation samples: {len(val_dataset)}")
    
    # Train
    trainer = ClinicalSummarizationTrainer(
        training_config=training_config,
        model_config=model_config,
        hf_token=hf_token,
    )
    trainer.setup()
    
    logger.info("Starting training...")
    trainer.train(
        train_dataset=train_dataset,
        val_dataset=val_dataset,
        resume_from_checkpoint=args.resume_from,
    )
    
    save_path = trainer.save_model()
    
    logger.info("=" * 60)
    logger.info("Training Complete!")
    logger.info(f"Model saved to: {save_path}")
    logger.info("=" * 60)
    
    return save_path


if __name__ == "__main__":
    main()
