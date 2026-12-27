"""Custom training callbacks for logging and memory monitoring."""

import torch
from transformers import TrainerCallback, TrainerControl, TrainerState, TrainingArguments
import logging
from typing import Dict, Any

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class LoggingCallback(TrainerCallback):
    """Enhanced logging during training."""
    
    def on_log(self, args, state, control, logs=None, **kwargs):
        if logs is None:
            return
        
        metrics_str = " | ".join([
            f"{k}: {v:.4f}" if isinstance(v, float) else f"{k}: {v}"
            for k, v in logs.items() if not k.startswith("_")
        ])
        
        if metrics_str:
            logger.info(f"Step {state.global_step}: {metrics_str}")
    
    def on_epoch_end(self, args, state, control, **kwargs):
        logger.info(f"Completed epoch {int(state.epoch)}/{int(args.num_train_epochs)}")
    
    def on_train_begin(self, args, state, control, **kwargs):
        logger.info("=" * 50)
        logger.info("Training started!")
        logger.info(f"Epochs: {args.num_train_epochs}, Batch: {args.per_device_train_batch_size}, "
                   f"Grad accum: {args.gradient_accumulation_steps}, LR: {args.learning_rate}")
        logger.info("=" * 50)
    
    def on_train_end(self, args, state, control, **kwargs):
        logger.info("=" * 50)
        logger.info(f"Training completed! Total steps: {state.global_step}")
        logger.info("=" * 50)


class MemoryCallback(TrainerCallback):
    """Monitor GPU memory usage during training."""
    
    def __init__(self, log_every_n_steps: int = 100):
        self.log_every_n_steps = log_every_n_steps
    
    def on_step_end(self, args, state, control, **kwargs):
        if state.global_step % self.log_every_n_steps != 0:
            return
        
        if torch.cuda.is_available():
            allocated = torch.cuda.memory_allocated() / 1024**3
            reserved = torch.cuda.memory_reserved() / 1024**3
            max_alloc = torch.cuda.max_memory_allocated() / 1024**3
            logger.info(f"GPU Memory - Alloc: {allocated:.2f}GB, Res: {reserved:.2f}GB, Max: {max_alloc:.2f}GB")


class EarlyStoppingCallback(TrainerCallback):
    """Stop training if eval loss stops improving."""
    
    def __init__(self, patience: int = 3, min_delta: float = 0.01):
        self.patience = patience
        self.min_delta = min_delta
        self.best_loss = float("inf")
        self.counter = 0
    
    def on_evaluate(self, args, state, control, metrics=None, **kwargs):
        if metrics is None:
            return
        
        eval_loss = metrics.get("eval_loss", float("inf"))
        
        if eval_loss < self.best_loss - self.min_delta:
            self.best_loss = eval_loss
            self.counter = 0
        else:
            self.counter += 1
            logger.info(f"Early stopping counter: {self.counter}/{self.patience}")
            if self.counter >= self.patience:
                logger.info("Early stopping triggered!")
                control.should_training_stop = True


class SaveBestModelCallback(TrainerCallback):
    """Save model when eval loss improves."""
    
    def __init__(self):
        self.best_loss = float("inf")
    
    def on_evaluate(self, args, state, control, metrics=None, **kwargs):
        if metrics is None:
            return
        
        eval_loss = metrics.get("eval_loss", float("inf"))
        if eval_loss < self.best_loss:
            self.best_loss = eval_loss
            logger.info(f"New best model! Eval loss: {eval_loss:.4f}")
            control.should_save = True
