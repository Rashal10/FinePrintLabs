#!/usr/bin/env python
import argparse
from pathlib import Path

from torch.utils.data import DataLoader
from transformers import AutoTokenizer

from ambigov.config import Config
from ambigov.model import SimplificationModel
from ambigov.data.dataset import SimplificationDataset, collate_fn, create_dummy_dataset
from ambigov.training.trainer import Trainer, set_seed


def main():
    parser = argparse.ArgumentParser(description="Train AmbiGov simplification model")
    parser.add_argument("--config", type=str, default="configs/default.yaml")
    parser.add_argument("--train-data", type=str, default=None)
    parser.add_argument("--val-data", type=str, default=None)
    parser.add_argument("--output-dir", type=str, default=None, help="overrides output.checkpoint_dir")
    parser.add_argument("--create-dummy", action="store_true")
    args = parser.parse_args()
    
    config = Config.from_yaml(args.config)
    set_seed(config.training.seed)
    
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
    print(f"Done! Final training loss: {results['final_loss']:.4f}")
    if val_loader:
        print(f"Best validation loss: {results['best_loss']:.4f}")


if __name__ == "__main__":
    main()
