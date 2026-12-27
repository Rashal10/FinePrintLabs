"""Training pipeline for clinical notes summarization using SFTTrainer."""

import logging
import os
from pathlib import Path
from typing import Optional

import pandas as pd
from trl import SFTConfig, SFTTrainer

from config.model_config import ModelConfig, get_model_config
from config.training_config import TrainingConfig, get_training_config
from data.dataset import tokenize_pairs
from model.qlora_model import load_model_for_training

from .callbacks import LoggingCallback, MemoryCallback

logger = logging.getLogger(__name__)


class ClinicalSummarizationTrainer:
    """Trainer for clinical notes summarization with QLoRA."""

    def __init__(
        self,
        training_config: Optional[TrainingConfig] = None,
        model_config: Optional[ModelConfig] = None,
    ):
        self.training_config = training_config or get_training_config("default")
        self.model_config = model_config or get_model_config("default")
        self.model = None
        self.tokenizer = None
        self.trainer = None

    def setup(self):
        logger.info("Setting up model and tokenizer...")
        self.model, self.tokenizer = load_model_for_training(config=self.model_config, token=os.getenv("HF_TOKEN"))

    def train(
        self,
        train_data: pd.DataFrame,
        val_data: Optional[pd.DataFrame] = None,
        resume_from_checkpoint: Optional[str] = None,
    ):
        """Train on frames with "text" and "summary" columns."""
        if self.model is None:
            self.setup()

        config = self.training_config
        Path(config.output_dir).mkdir(parents=True, exist_ok=True)
        # The labels already hide the prompt, so the loss covers the summary and the stop token only.
        train_set = tokenize_pairs(train_data, self.tokenizer, config.max_seq_length)
        val_set = tokenize_pairs(val_data, self.tokenizer, config.max_seq_length) if val_data is not None else None

        settings = config.to_dict()
        if val_set is None:
            settings["eval_strategy"] = "no"
        self.trainer = SFTTrainer(
            model=self.model,
            args=SFTConfig(**settings, packing=False),
            train_dataset=train_set,
            eval_dataset=val_set,
            processing_class=self.tokenizer,
            callbacks=[LoggingCallback(), MemoryCallback()],
        )
        result = self.trainer.train(resume_from_checkpoint=resume_from_checkpoint)
        logger.info(f"Training completed! Loss: {result.training_loss:.4f}")
        return result

    def save_model(self, output_path: Optional[str] = None) -> str:
        if self.trainer is None:
            raise ValueError("No trainer found. Train the model first.")
        save_path = output_path or os.path.join(self.training_config.output_dir, "final_model")
        self.trainer.model.save_pretrained(save_path)
        self.tokenizer.save_pretrained(save_path)
        logger.info(f"Model saved to {save_path}")
        return save_path
