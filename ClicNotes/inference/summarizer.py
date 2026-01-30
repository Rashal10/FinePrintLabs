"""Inference pipeline for clinical notes summarization."""

import torch
from typing import Optional, List, Union
import logging

from model.qlora_model import load_model_for_inference
from config.model_config import ModelConfig, get_model_config
from data.prompts import format_inference_prompt
from data.preprocessing import ClinicalTextPreprocessor

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class ClinicalSummarizer:
    """Summarization pipeline for clinical notes."""
    
    def __init__(
        self,
        model_path: str,
        model_config: Optional[ModelConfig] = None,
        hf_token: Optional[str] = None,
        device: Optional[str] = None,
    ):
        self.model_path = model_path
        self.model_config = model_config or get_model_config("default")
        self.hf_token = hf_token
        self.device = device or ("cuda" if torch.cuda.is_available() else "cpu")
        
        self.model = None
        self.tokenizer = None
        self.preprocessor = ClinicalTextPreprocessor()
        self._loaded = False
    
    def load(self):
        if self._loaded:
            return
        
        logger.info(f"Loading model from {self.model_path}...")
        self.model, self.tokenizer = load_model_for_inference(
            model_path=self.model_path,
            config=self.model_config,
            token=self.hf_token,
        )
        self._loaded = True
        logger.info(f"Model loaded on {self.device}")
    
    def summarize(
        self,
        clinical_note: str,
        preprocess: bool = True,
        max_new_tokens: int = 512,
        temperature: float = 0.7,
        top_p: float = 0.9,
        do_sample: bool = True,
    ) -> str:
        """Generate a summary for a clinical note."""
        if not self._loaded:
            self.load()
        
        if preprocess:
            clinical_note = self.preprocessor.preprocess(clinical_note)
        
        prompt = format_inference_prompt(clinical_note)
        
        inputs = self.tokenizer(
            prompt,
            return_tensors="pt",
            truncation=True,
            max_length=2048,
        ).to(self.model.device)
        
        with torch.no_grad():
            outputs = self.model.generate(
                **inputs,
                max_new_tokens=max_new_tokens,
                temperature=temperature if do_sample else 1.0,
                top_p=top_p,
                do_sample=do_sample,
                pad_token_id=self.tokenizer.pad_token_id,
                eos_token_id=self.tokenizer.eos_token_id,
                repetition_penalty=1.1,
            )
        
        input_length = inputs["input_ids"].shape[1]
        generated = self.tokenizer.decode(outputs[0][input_length:], skip_special_tokens=True)
        return generated.strip()
    
    def summarize_batch(self, clinical_notes: List[str], **kwargs) -> List[str]:
        """Generate summaries for multiple clinical notes."""
        summaries = []
        for i, note in enumerate(clinical_notes):
            logger.info(f"Processing note {i+1}/{len(clinical_notes)}")
            summaries.append(self.summarize(note, **kwargs))
        return summaries
    
    def __call__(self, clinical_note: Union[str, List[str]], **kwargs) -> Union[str, List[str]]:
        if isinstance(clinical_note, list):
            return self.summarize_batch(clinical_note, **kwargs)
        return self.summarize(clinical_note, **kwargs)


def summarize_note(clinical_note: str, model_path: str, hf_token: Optional[str] = None, **kwargs) -> str:
    """Convenience function to summarize a single note."""
    return ClinicalSummarizer(model_path=model_path, hf_token=hf_token).summarize(clinical_note, **kwargs)


if __name__ == "__main__":
    example_note = """
    ADMISSION DATE: 2024-01-15
    DISCHARGE DATE: 2024-01-20
    
    CHIEF COMPLAINT: Chest pain
    
    HISTORY OF PRESENT ILLNESS:
    65-year-old male with history of hypertension and diabetes presents with 
    chest pain radiating to left arm for 3 hours. Associated with diaphoresis.
    
    HOSPITAL COURSE:
    Admitted to CCU. Troponin elevated at 2.5. Underwent cardiac catheterization
    showing 90% LAD stenosis. Successful PCI with DES placement. 
    Post-procedure course uncomplicated.
    
    DISCHARGE MEDICATIONS:
    1. Aspirin 81mg daily
    2. Clopidogrel 75mg daily
    3. Atorvastatin 80mg daily
    """
    
    print("Example clinical note:")
    print(example_note)
    print("\nTo summarize, run:")
    print('summarizer = ClinicalSummarizer("path/to/model")')
    print('summary = summarizer.summarize(note)')
