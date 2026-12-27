"""PEFT/LoRA configuration utilities."""

import torch
from transformers import BitsAndBytesConfig
from peft import LoraConfig, TaskType
from typing import Optional

from config.model_config import ModelConfig


def get_bnb_config(config: Optional[ModelConfig] = None) -> BitsAndBytesConfig:
    """Create 4-bit quantization config."""
    if config is None:
        from config.model_config import get_model_config
        config = get_model_config("default")
    
    compute_dtype = getattr(torch, config.bnb_4bit_compute_dtype)
    
    # Fall back to fp16 if bf16 not supported
    if compute_dtype == torch.bfloat16:
        if not torch.cuda.is_available() or not torch.cuda.is_bf16_supported():
            compute_dtype = torch.float16
    
    return BitsAndBytesConfig(
        load_in_4bit=config.load_in_4bit,
        bnb_4bit_quant_type=config.bnb_4bit_quant_type,
        bnb_4bit_compute_dtype=compute_dtype,
        bnb_4bit_use_double_quant=config.bnb_4bit_use_double_quant,
    )


def get_lora_config(config: Optional[ModelConfig] = None) -> LoraConfig:
    """Create LoRA adapter config."""
    if config is None:
        from config.model_config import get_model_config
        config = get_model_config("default")
    
    return LoraConfig(
        r=config.lora_r,
        lora_alpha=config.lora_alpha,
        lora_dropout=config.lora_dropout,
        target_modules=config.target_modules,
        task_type=TaskType.CAUSAL_LM,
        bias=config.bias,
        modules_to_save=None,
    )


def get_lora_config_for_inference(r: int = 64, alpha: int = 128, dropout: float = 0.0) -> LoraConfig:
    """LoRA config for inference (no dropout)."""
    return LoraConfig(
        r=r,
        lora_alpha=alpha,
        lora_dropout=dropout,
        target_modules=[
            "q_proj", "k_proj", "v_proj", "o_proj",
            "gate_proj", "up_proj", "down_proj",
        ],
        task_type=TaskType.CAUSAL_LM,
        bias="none",
        inference_mode=True,
    )


LORA_PRESETS = {
    "efficient": {"r": 32, "alpha": 64, "dropout": 0.05},
    "balanced": {"r": 64, "alpha": 128, "dropout": 0.05},
    "quality": {"r": 128, "alpha": 256, "dropout": 0.1},
}


def get_preset_lora_config(preset: str = "balanced") -> LoraConfig:
    if preset not in LORA_PRESETS:
        raise ValueError(f"Unknown preset: {preset}. Available: {list(LORA_PRESETS.keys())}")
    
    s = LORA_PRESETS[preset]
    return LoraConfig(
        r=s["r"],
        lora_alpha=s["alpha"],
        lora_dropout=s["dropout"],
        target_modules=[
            "q_proj", "k_proj", "v_proj", "o_proj",
            "gate_proj", "up_proj", "down_proj",
        ],
        task_type=TaskType.CAUSAL_LM,
        bias="none",
    )
