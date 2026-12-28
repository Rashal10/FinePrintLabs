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
