"""Training configuration for clinical notes summarizer."""

from dataclasses import dataclass, field, replace
from typing import Optional


@dataclass
class TrainingConfig:
    """Training hyperparameters, chosen to limit GPU memory use."""
    
    output_dir: str = "outputs/"
    num_train_epochs: int = 3
    per_device_train_batch_size: int = 2
    per_device_eval_batch_size: int = 2
    gradient_accumulation_steps: int = 8  # effective batch = 16
    
    learning_rate: float = 2e-4
    weight_decay: float = 0.01
    warmup_ratio: float = 0.03
    lr_scheduler_type: str = "cosine"
    
    max_seq_length: int = 1024
    
    logging_steps: int = 10
    save_steps: int = 100
    save_total_limit: int = 3
    eval_steps: int = 100
    evaluation_strategy: str = "steps"
    
    fp16: bool = False
    bf16: bool = True
    
    gradient_checkpointing: bool = True
    optim: str = "paged_adamw_32bit"
    
    max_samples: Optional[int] = None
    train_split: float = 0.9
    seed: int = 42
    
    report_to: str = "none"
    run_name: Optional[str] = None
    
    def to_dict(self) -> dict:
        return {
            "output_dir": self.output_dir,
            "num_train_epochs": self.num_train_epochs,
            "per_device_train_batch_size": self.per_device_train_batch_size,
            "per_device_eval_batch_size": self.per_device_eval_batch_size,
            "gradient_accumulation_steps": self.gradient_accumulation_steps,
            "learning_rate": self.learning_rate,
            "weight_decay": self.weight_decay,
            "warmup_steps": self.warmup_ratio,  # a value below 1 is a share of all steps
            "lr_scheduler_type": self.lr_scheduler_type,
            "logging_steps": self.logging_steps,
            "save_steps": self.save_steps,
            "save_total_limit": self.save_total_limit,
            "eval_steps": self.eval_steps,
            "max_length": self.max_seq_length,
            "eval_strategy": self.evaluation_strategy,
            "fp16": self.fp16,
            "bf16": self.bf16,
            "gradient_checkpointing": self.gradient_checkpointing,
            "optim": self.optim,
            "report_to": self.report_to,
            "run_name": self.run_name,
            "seed": self.seed,
        }


CONFIGS = {
    "default": TrainingConfig(),
    "debug": TrainingConfig(
        num_train_epochs=1,
        max_samples=100,
        logging_steps=5,
        save_steps=50,
        eval_steps=50,
    ),
    "full_training": TrainingConfig(
        num_train_epochs=5,
        max_seq_length=2048,
        gradient_accumulation_steps=16,
    ),
}


def get_training_config(name: str = "default") -> TrainingConfig:
    if name not in CONFIGS:
        raise ValueError(f"Unknown config: {name}. Available: {list(CONFIGS.keys())}")
    return replace(CONFIGS[name])
