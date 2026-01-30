#!/usr/bin/env python
import argparse
from pathlib import Path

import torch
from torch.utils.data import DataLoader
from transformers import AutoTokenizer

from ambigov.config import Config
from ambigov.model import SimplificationModel
from ambigov.data.dataset import SimplificationDataset, create_dummy_dataset
from ambigov.training.trainer import Trainer


def main():
    parser = argparse.ArgumentParser(description="Train AmbiGov simplification model")
    parser.add_argument("--config", type=str, default="configs/default.yaml")
    parser.add_argument("--train-data", type=str, default=None)
    parser.add_argument("--val-data", type=str, default=None)
    parser.add_argument("--output-dir", type=str, default="checkpoints")
    parser.add_argument("--create-dummy", action="store_true")
    args = parser.parse_args()
    
    config = Config.from_yaml(args.config) if Path(args.config).exists() else Config()
    
    if args.create_dummy:
        train_path = Path("data/train.jsonl")
        val_path = Path("data/val.jsonl")
        create_dummy_dataset(train_path, n_examples=100)
        create_dummy_dataset(val_path, n_examples=20)
        args.train_data = str(train_path)
        args.val_data = str(val_path)
    
    if not args.train_data:
        print("No training data specified. Use --train-data or --create-dummy")
        return
    
    print(f"Loading model: {config.model.name}")
    tokenizer = AutoTokenizer.from_pretrained(config.model.name)
    
    train_dataset = SimplificationDataset(args.train_data, tokenizer, config.model.max_length)
    val_dataset = None
    if args.val_data:
        val_dataset = SimplificationDataset(args.val_data, tokenizer, config.model.max_length)
    
    train_loader = DataLoader(
        train_dataset,
        batch_size=config.training.batch_size,
        shuffle=True,
        collate_fn=collate_fn,
    )
    val_loader = None
    if val_dataset:
        val_loader = DataLoader(
            val_dataset,
            batch_size=config.training.batch_size,
            shuffle=False,
            collate_fn=collate_fn,
        )
    
    model = SimplificationModel(config)
    
    trainer = Trainer(
        model=model,
        config=config,
        train_loader=train_loader,
        val_loader=val_loader,
        output_dir=args.output_dir,
    )
    
    print("Starting training...")
    results = trainer.train()
    print(f"Done! Best loss: {results['best_loss']:.4f}")


def collate_fn(batch):
    return {
        "input_ids": torch.stack([x["input_ids"] for x in batch]),
        "attention_mask": torch.stack([x["attention_mask"] for x in batch]),
        "labels": torch.stack([x["labels"] for x in batch]),
        "source_text": [x["source_text"] for x in batch],
        "section_type": [x["section_type"] for x in batch],
    }


if __name__ == "__main__":
    main()
