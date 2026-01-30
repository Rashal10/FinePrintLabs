"""Model configuration for LLaMA 3 8B with QLoRA."""

from dataclasses import dataclass, replace
from typing import List, Optional


@dataclass
class ModelConfig:
    """LLaMA 3 8B with QLoRA adapter settings."""
    
    model_name: str = "meta-llama/Meta-Llama-3-8B-Instruct"
    
    # 4-bit quantization
    load_in_4bit: bool = True
    bnb_4bit_quant_type: str = "nf4"
    bnb_4bit_compute_dtype: str = "bfloat16"
    bnb_4bit_use_double_quant: bool = True
    
    # LoRA
    lora_r: int = 64
    lora_alpha: int = 128
    lora_dropout: float = 0.05
    target_modules: List[str] = None
    
    task_type: str = "CAUSAL_LM"
    bias: str = "none"
    
    # Generation
    max_new_tokens: int = 512
    temperature: float = 0.7
    top_p: float = 0.9
    do_sample: bool = True
    
    def __post_init__(self):
        if self.target_modules is None:
            self.target_modules = [
                "q_proj", "k_proj", "v_proj", "o_proj",
                "gate_proj", "up_proj", "down_proj",
            ]
    
    def get_bnb_config_dict(self) -> dict:
        import torch
        compute_dtype = getattr(torch, self.bnb_4bit_compute_dtype)
        return {
            "load_in_4bit": self.load_in_4bit,
            "bnb_4bit_quant_type": self.bnb_4bit_quant_type,
            "bnb_4bit_compute_dtype": compute_dtype,
            "bnb_4bit_use_double_quant": self.bnb_4bit_use_double_quant,
        }
    
    def get_lora_config_dict(self) -> dict:
        return {
            "r": self.lora_r,
            "lora_alpha": self.lora_alpha,
            "lora_dropout": self.lora_dropout,
            "target_modules": self.target_modules,
            "task_type": self.task_type,
            "bias": self.bias,
        }
    
    def get_generation_config_dict(self) -> dict:
        return {
            "max_new_tokens": self.max_new_tokens,
            "temperature": self.temperature,
            "top_p": self.top_p,
            "do_sample": self.do_sample,
        }


MODEL_CONFIGS = {
    "default": ModelConfig(),
    "low_memory": ModelConfig(lora_r=32, lora_alpha=64, max_new_tokens=256),
    "high_quality": ModelConfig(lora_r=128, lora_alpha=256, max_new_tokens=1024),
}


def get_model_config(name: str = "default") -> ModelConfig:
    if name not in MODEL_CONFIGS:
        raise ValueError(f"Unknown config: {name}. Available: {list(MODEL_CONFIGS.keys())}")
    return replace(MODEL_CONFIGS[name])
