from dataclasses import dataclass, field, fields
from typing import Dict

import yaml

from .extractors import SECTION_TYPES


@dataclass
class ModelConfig:
    name: str = "google/flan-t5-base"
    max_length: int = 512


@dataclass
class TrainingConfig:
    batch_size: int = 8
    learning_rate: float = 5e-5
    epochs: int = 3
    warmup_ratio: float = 0.1  # share of all optimizer steps
    gradient_accumulation: int = 4
    seed: int = 42


@dataclass
class OutputConfig:
    checkpoint_dir: str = "checkpoints"
    save_every: int = 0  # optimizer steps between extra checkpoints; 0 turns them off


def _check_keys(name: str, data: dict, allowed) -> None:
    unknown = sorted(set(data) - set(allowed))
    if unknown:
        raise ValueError(f"Unknown setting in {name}: {', '.join(unknown)}. Allowed: {', '.join(sorted(allowed))}")


@dataclass
class Config:
    model: ModelConfig = field(default_factory=ModelConfig)
    training: TrainingConfig = field(default_factory=TrainingConfig)
    output: OutputConfig = field(default_factory=OutputConfig)
    section_weights: Dict[str, float] = field(default_factory=lambda: {
        "obligations": 1.5,
        "deadlines": 2.0,
        "penalties": 1.8,
        "definitions": 1.0,
        "general": 0.8,
    })

    @classmethod
    def from_yaml(cls, path: str) -> "Config":
        with open(path, encoding="utf-8") as f:
            data = yaml.safe_load(f) or {}
        _check_keys(str(path), data, [f.name for f in fields(cls)])
        cfg = cls()
        for name, kind in (("model", ModelConfig), ("training", TrainingConfig), ("output", OutputConfig)):
            if name in data:
                _check_keys(name, data[name], [f.name for f in fields(kind)])
                # YAML reads "5e-5" as text, so convert to the declared type.
                setattr(cfg, name, kind(**{k: type(getattr(kind(), k))(v) for k, v in data[name].items()}))
        if "section_weights" in data:
            _check_keys("section_weights", data["section_weights"], SECTION_TYPES)
            cfg.section_weights.update(data["section_weights"])
        return cfg
