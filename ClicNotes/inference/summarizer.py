"""Inference pipeline for clinical notes summarization. Research use only."""

import logging
import os
from typing import List, Optional

import torch

from config.model_config import ModelConfig, get_model_config
from data.preprocessing import ClinicalTextPreprocessor
from data.prompts import fit_prompt
from model.qlora_model import load_model_for_inference

logger = logging.getLogger(__name__)


class ClinicalSummarizer:
    """Loads a base model with trained adapters and summarizes notes."""

    def __init__(self, model_path: str, model_config: Optional[ModelConfig] = None):
        self.model_path = model_path
        self.model_config = model_config or get_model_config("default")
        self.preprocessor = ClinicalTextPreprocessor()
        self.model = None
        self.tokenizer = None
        self.n_shortened = 0  # notes that were too long to read in full

    def load(self):
        if self.model is None:
            self.model, self.tokenizer = load_model_for_inference(
                model_path=self.model_path, config=self.model_config, token=os.getenv("HF_TOKEN"),
            )

    def summarize(self, note: str, max_new_tokens: Optional[int] = None) -> str:
        """The same note always gives the same summary."""
        self.load()
        ids, shortened = fit_prompt(self.tokenizer, self.preprocessor.preprocess(note), self.model_config.max_input_tokens)
        if shortened:
            self.n_shortened += 1
            logger.warning(f"Note shortened to fit {self.model_config.max_input_tokens} tokens; the summary may miss facts.")
        input_ids = torch.tensor([ids], device=self.model.device)
        with torch.no_grad():
            # No sampling and no repetition penalty: both can alter numbers that must be repeated exactly.
            # Set them all here, because base models ship their own sampling defaults.
            output = self.model.generate(
                input_ids=input_ids,
                attention_mask=torch.ones_like(input_ids),
                max_new_tokens=max_new_tokens or self.model_config.max_new_tokens,
                do_sample=False,
                temperature=None,
                top_p=None,
                top_k=None,
                repetition_penalty=1.0,
                pad_token_id=self.tokenizer.pad_token_id,
                eos_token_id=self.tokenizer.eos_token_id,
            )
        return self.tokenizer.decode(output[0][len(ids):], skip_special_tokens=True).strip()

    def summarize_batch(self, notes: List[str], **kwargs) -> List[str]:
        return [self.summarize(note, **kwargs) for note in notes]
