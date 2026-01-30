"""Evaluation pipeline for clinical summarization models."""

import json
import torch
from pathlib import Path
from typing import List, Dict, Optional, Tuple
from tqdm import tqdm
import pandas as pd
import logging

from model.qlora_model import load_model_for_inference
from config.model_config import ModelConfig, get_model_config
from data.prompts import format_inference_prompt
from .metrics import compute_all_metrics, format_metrics_report

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class ModelEvaluator:
    """Evaluator for clinical summarization models."""
    
    def __init__(
        self,
        model_path: str,
        model_config: Optional[ModelConfig] = None,
        hf_token: Optional[str] = None,
    ):
        self.model_path = model_path
        self.model_config = model_config or get_model_config("default")
        self.hf_token = hf_token
        self.model = None
        self.tokenizer = None
    
    def load_model(self):
        logger.info(f"Loading model from {self.model_path}...")
        self.model, self.tokenizer = load_model_for_inference(
            model_path=self.model_path,
            config=self.model_config,
            token=self.hf_token,
        )
        logger.info("Model loaded!")
    
    def generate_summary(
        self,
        clinical_note: str,
        max_new_tokens: int = 512,
        temperature: float = 0.7,
        top_p: float = 0.9,
    ) -> str:
        if self.model is None:
            self.load_model()
        
        prompt = format_inference_prompt(clinical_note)
        inputs = self.tokenizer(
            prompt,
            return_tensors="pt",
            truncation=True,
            max_length=self.model_config.max_new_tokens * 2,
        ).to(self.model.device)
        
        with torch.no_grad():
            outputs = self.model.generate(
                **inputs,
                max_new_tokens=max_new_tokens,
                temperature=temperature,
                top_p=top_p,
                do_sample=True,
                pad_token_id=self.tokenizer.pad_token_id,
                eos_token_id=self.tokenizer.eos_token_id,
            )
        
        generated = self.tokenizer.decode(
            outputs[0][inputs["input_ids"].shape[1]:],
            skip_special_tokens=True,
        )
        return generated.strip()
    
    def generate_summaries_batch(self, clinical_notes: List[str], batch_size: int = 1, **kwargs) -> List[str]:
        summaries = []
        for i in tqdm(range(0, len(clinical_notes), batch_size), desc="Generating"):
            for note in clinical_notes[i:i + batch_size]:
                summaries.append(self.generate_summary(note, **kwargs))
        return summaries
    
    def evaluate(
        self,
        test_data: pd.DataFrame,
        text_column: str = "text",
        summary_column: str = "summary",
        max_samples: Optional[int] = None,
    ) -> Tuple[Dict[str, float], pd.DataFrame]:
        if self.model is None:
            self.load_model()
        
        if max_samples and len(test_data) > max_samples:
            test_data = test_data.sample(n=max_samples, random_state=42)
        
        logger.info(f"Evaluating on {len(test_data)} samples...")
        
        clinical_notes = test_data[text_column].tolist()
        references = test_data[summary_column].tolist()
        predictions = self.generate_summaries_batch(clinical_notes)
        
        metrics = compute_all_metrics(predictions, references)
        
        results_df = pd.DataFrame({
            "clinical_note": clinical_notes,
            "reference_summary": references,
            "generated_summary": predictions,
        })
        
        return metrics, results_df


def evaluate_model(
    model_path: str,
    test_data: pd.DataFrame,
    output_dir: str = "results/",
    text_column: str = "text",
    summary_column: str = "summary",
    max_samples: Optional[int] = None,
    hf_token: Optional[str] = None,
) -> Dict[str, float]:
    """Evaluate a model and save results."""
    output_path = Path(output_dir)
    output_path.mkdir(parents=True, exist_ok=True)
    
    evaluator = ModelEvaluator(model_path=model_path, hf_token=hf_token)
    metrics, results_df = evaluator.evaluate(
        test_data=test_data,
        text_column=text_column,
        summary_column=summary_column,
        max_samples=max_samples,
    )
    
    with open(output_path / "metrics.json", "w") as f:
        json.dump(metrics, f, indent=2)
    
    results_df.to_csv(output_path / "predictions.csv", index=False)
    
    print(format_metrics_report(metrics))
    return metrics


def run_evaluation(
    model_path: str,
    test_data_path: str,
    output_dir: str = "results/",
    max_samples: Optional[int] = None,
    hf_token: Optional[str] = None,
) -> Dict[str, float]:
    """Run evaluation from file paths."""
    logger.info(f"Loading test data from {test_data_path}...")
    test_data = pd.read_csv(test_data_path)
    
    return evaluate_model(
        model_path=model_path,
        test_data=test_data,
        output_dir=output_dir,
        max_samples=max_samples,
        hf_token=hf_token,
    )
