from dataclasses import dataclass, field
from typing import Dict
import yaml


@dataclass
class ModelConfig:
    name: str = "google/flan-t5-base"
    max_length: int = 512


@dataclass
class TrainingConfig:
    batch_size: int = 8
    learning_rate: float = 5e-5
    epochs: int = 3
    warmup_steps: int = 500
    gradient_accumulation: int = 4


@dataclass
class LossConfig:
    language_model: float = 1.0
    omission_penalty: float = 0.3
    section_weight: float = 0.2


@dataclass
class Config:
    model: ModelConfig = field(default_factory=ModelConfig)
    training: TrainingConfig = field(default_factory=TrainingConfig)
    loss: LossConfig = field(default_factory=LossConfig)
    
    section_weights: Dict[str, float] = field(default_factory=lambda: {
        "obligations": 1.5,
        "deadlines": 2.0,
        "penalties": 1.8,
        "definitions": 1.0,
        "general": 0.8,
    })
    
    @classmethod
    def from_yaml(cls, path: str) -> "Config":
        with open(path) as f:
            data = yaml.safe_load(f)
        
        cfg = cls()
        if "model" in data:
            cfg.model = ModelConfig(**data["model"])
        if "training" in data:
            cfg.training = TrainingConfig(**data["training"])
        if "loss" in data:
            cfg.loss = LossConfig(**data["loss"])
        if "section_weights" in data:
            cfg.section_weights = data["section_weights"]
        
        return cfg
