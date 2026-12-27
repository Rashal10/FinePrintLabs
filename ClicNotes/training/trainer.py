"""Training pipeline for clinical notes summarization using SFTTrainer."""

import os
import torch
from pathlib import Path
from transformers import TrainingArguments
from trl import SFTTrainer, DataCollatorForCompletionOnlyLM
from datasets import Dataset
import logging
from typing import Optional, Dict

from config.training_config import TrainingConfig, get_training_config
from config.model_config import ModelConfig, get_model_config
from model.qlora_model import load_model_for_training
from data.prompts import format_prompt
from .callbacks import LoggingCallback, MemoryCallback

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class ClinicalSummarizationTrainer:
    """Trainer for clinical notes summarization with QLoRA."""
    
    def __init__(
        self,
        training_config: Optional[TrainingConfig] = None,
        model_config: Optional[ModelConfig] = None,
        hf_token: Optional[str] = None,
    ):
        self.training_config = training_config or get_training_config("default")
        self.model_config = model_config or get_model_config("default")
        self.hf_token = hf_token or os.getenv("HF_TOKEN")
        
        self.model = None
        self.tokenizer = None
        self.trainer = None
    
    def setup(self):
        logger.info("Setting up model and tokenizer...")
        self.model, self.tokenizer = load_model_for_training(
            config=self.model_config,
            token=self.hf_token,
        )
        logger.info("Model and tokenizer loaded!")
    
    def prepare_dataset(self, train_data: Dataset, val_data: Optional[Dataset] = None):
        def formatting_func(examples):
            outputs = []
            for text, summary in zip(examples["text"], examples["summary"]):
                outputs.append(format_prompt(text, summary))
            return outputs
        
        datasets = {"train": train_data}
        if val_data is not None:
            datasets["validation"] = val_data
        
        return datasets, formatting_func
    
    def train(
        self,
        train_dataset: Dataset,
        val_dataset: Optional[Dataset] = None,
        resume_from_checkpoint: Optional[str] = None,
    ):
        if self.model is None:
            self.setup()
        
        output_dir = Path(self.training_config.output_dir)
        output_dir.mkdir(parents=True, exist_ok=True)
        
        datasets, formatting_func = self.prepare_dataset(train_dataset, val_dataset)
        
        training_args = TrainingArguments(
            **self.training_config.to_dict(),
            remove_unused_columns=True,  # the collator can't batch the raw text columns
            dataloader_pin_memory=True,
            group_by_length=True,
        )
        
        # Response template - only compute loss on assistant output
        response_template = "<|start_header_id|>assistant<|end_header_id|>\n\n"
        collator = DataCollatorForCompletionOnlyLM(
            response_template=response_template,
            tokenizer=self.tokenizer,
        )
        
        self.trainer = SFTTrainer(
            model=self.model,
            args=training_args,
            train_dataset=datasets["train"],
            eval_dataset=datasets.get("validation"),
            tokenizer=self.tokenizer,
            formatting_func=formatting_func,
            data_collator=collator,
            max_seq_length=self.training_config.max_seq_length,
            packing=False,
            callbacks=[LoggingCallback(), MemoryCallback()],
        )
        
        logger.info("Starting training...")
        logger.info(f"Training samples: {len(train_dataset)}")
        if val_dataset:
            logger.info(f"Validation samples: {len(val_dataset)}")
        
        train_result = self.trainer.train(resume_from_checkpoint=resume_from_checkpoint)
        
        logger.info(f"Training completed! Loss: {train_result.training_loss:.4f}")
        return train_result
    
    def save_model(self, output_path: Optional[str] = None):
        if self.trainer is None:
            raise ValueError("No trainer found. Train the model first.")
        
        save_path = output_path or os.path.join(self.training_config.output_dir, "final_model")
        
        logger.info(f"Saving model to {save_path}")
        self.trainer.model.save_pretrained(save_path)
        self.tokenizer.save_pretrained(save_path)
        logger.info("Model saved!")
        
        return save_path


def train_model(
    train_data: Dataset,
    val_data: Optional[Dataset] = None,
    training_config: Optional[TrainingConfig] = None,
    model_config: Optional[ModelConfig] = None,
    hf_token: Optional[str] = None,
    output_path: Optional[str] = None,
) -> str:
    """Convenience function to train end-to-end."""
    trainer = ClinicalSummarizationTrainer(
        training_config=training_config,
        model_config=model_config,
        hf_token=hf_token,
    )
    trainer.setup()
    trainer.train(train_data, val_data)
    return trainer.save_model(output_path)
