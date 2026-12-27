"""QLoRA model loading for training and inference."""

import torch
from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
from peft import prepare_model_for_kbit_training, get_peft_model, PeftModel
import logging
from typing import Tuple, Optional

from config.model_config import ModelConfig, get_model_config
from .peft_config import get_lora_config, get_bnb_config

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


def set_pad_token(tokenizer) -> None:
    """Padding needs its own token. If it shares one with "stop", hiding padding can hide the stop signal too."""
    if tokenizer.pad_token is not None and tokenizer.pad_token != tokenizer.eos_token:
        return
    vocab = tokenizer.get_vocab()
    for candidate in ("<|finetune_right_pad_id|>", "<|reserved_special_token_0|>", "<pad>", "<unk>"):
        if candidate in vocab and candidate != tokenizer.eos_token:
            tokenizer.pad_token = candidate
            return
    raise ValueError("This tokenizer has no spare token for padding. Choose another base model.")


def load_tokenizer(model_name: str, token: Optional[str] = None) -> AutoTokenizer:
    logger.info(f"Loading tokenizer: {model_name}")
    
    tokenizer = AutoTokenizer.from_pretrained(
        model_name,
        token=token,
    )
    
    set_pad_token(tokenizer)
    tokenizer.padding_side = "right"
    return tokenizer


def load_model_for_training(
    config: Optional[ModelConfig] = None,
    token: Optional[str] = None,
) -> Tuple[AutoModelForCausalLM, AutoTokenizer]:
    """Load the base model with 4-bit quantization and LoRA adapters."""
    
    if config is None:
        config = get_model_config("default")
    
    logger.info(f"Loading model: {config.model_name}")
    logger.info(f"LoRA config: r={config.lora_r}, alpha={config.lora_alpha}")
    
    bnb_config = get_bnb_config(config)
    tokenizer = load_tokenizer(config.model_name, token)
    
    logger.info("Loading base model with 4-bit quantization...")
    model = AutoModelForCausalLM.from_pretrained(
        config.model_name,
        quantization_config=bnb_config,
        device_map="auto",
        token=token,
        dtype=bnb_config.bnb_4bit_compute_dtype,
    )
    
    model.gradient_checkpointing_enable()
    
    logger.info("Preparing model for k-bit training...")
    model = prepare_model_for_kbit_training(model, use_gradient_checkpointing=True)
    
    lora_config = get_lora_config(config)
    logger.info(f"Applying LoRA to modules: {config.target_modules}")
    model = get_peft_model(model, lora_config)
    
    trainable_params, all_params = model.get_nb_trainable_parameters()
    trainable_pct = 100 * trainable_params / all_params
    logger.info(f"Trainable: {trainable_params:,} / {all_params:,} ({trainable_pct:.2f}%)")
    
    return model, tokenizer


def load_model_for_inference(
    model_path: str,
    config: Optional[ModelConfig] = None,
    token: Optional[str] = None,
    merge_adapters: bool = False,
) -> Tuple[AutoModelForCausalLM, AutoTokenizer]:
    """Load fine-tuned model with LoRA adapters for inference."""
    
    if config is None:
        config = get_model_config("default")
    
    logger.info(f"Loading model for inference from: {model_path}")
    
    bnb_config = get_bnb_config(config)
    tokenizer = load_tokenizer(config.model_name, token)
    
    base_model = AutoModelForCausalLM.from_pretrained(
        config.model_name,
        quantization_config=bnb_config,
        device_map="auto",
        token=token,
        dtype=bnb_config.bnb_4bit_compute_dtype,
    )
    
    logger.info("Loading LoRA adapters...")
    model = PeftModel.from_pretrained(base_model, model_path, device_map="auto")
    
    if merge_adapters:
        logger.info("Merging adapters into base model...")
        model = model.merge_and_unload()
    
    model.eval()
    return model, tokenizer


def get_model_memory_footprint(model) -> dict:
    """Get GPU memory usage stats."""
    if torch.cuda.is_available():
        torch.cuda.synchronize()
        return {
            "allocated_gb": round(torch.cuda.memory_allocated() / 1024**3, 2),
            "reserved_gb": round(torch.cuda.memory_reserved() / 1024**3, 2),
            "max_allocated_gb": round(torch.cuda.max_memory_allocated() / 1024**3, 2),
        }
    return {"message": "CUDA not available"}
