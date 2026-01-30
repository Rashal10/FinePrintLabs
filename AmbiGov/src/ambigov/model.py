import torch
import torch.nn as nn
from typing import Dict, Optional, List
from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

from .config import Config
from .losses import LossConstrainedLoss
from .extractors import SectionParser, extract_critical_elements


class SimplificationModel(nn.Module):
    def __init__(self, config: Config):
        super().__init__()
        
        self.config = config
        self.model = AutoModelForSeq2SeqLM.from_pretrained(config.model.name)
        self.tokenizer = AutoTokenizer.from_pretrained(config.model.name)
        
        self.loss_fn = LossConstrainedLoss(
            omission_weight=config.loss.omission_penalty,
            section_weight=config.loss.section_weight,
            section_weights=config.section_weights,
        )
        
        self.section_parser = SectionParser()
    
    def forward(
        self,
        input_ids: torch.Tensor,
        attention_mask: torch.Tensor,
        labels: Optional[torch.Tensor] = None,
        source_texts: Optional[List[str]] = None,
        section_types: Optional[List[str]] = None,
    ) -> Dict[str, torch.Tensor]:
        outputs = self.model(
            input_ids=input_ids,
            attention_mask=attention_mask,
            labels=labels,
        )
        
        if labels is None or source_texts is None:
            return {"loss": outputs.loss, "logits": outputs.logits}
        
        with torch.no_grad():
            generated = self.model.generate(
                input_ids,
                max_length=self.config.model.max_length,
                num_beams=1,
            )
            output_texts = self.tokenizer.batch_decode(generated, skip_special_tokens=True)
        
        total_loss = torch.tensor(0.0, device=outputs.loss.device)
        batch_size = len(source_texts)
        
        for i in range(batch_size):
            section_type = section_types[i] if section_types else "general"
            loss_dict = self.loss_fn(
                lm_loss=outputs.loss,
                source_text=source_texts[i],
                output_text=output_texts[i],
                section_type=section_type,
            )
            total_loss += loss_dict["total"]
        
        return {
            "loss": total_loss / batch_size,
            "lm_loss": outputs.loss,
            "logits": outputs.logits,
        }
    
    def simplify(self, text: str, max_length: Optional[int] = None, num_beams: int = 4) -> str:
        max_len = max_length or self.config.model.max_length
        input_text = f"simplify: {text}"
        
        inputs = self.tokenizer(
            input_text,
            return_tensors="pt",
            max_length=max_len,
            truncation=True,
        )
        
        device = next(self.model.parameters()).device
        inputs = {k: v.to(device) for k, v in inputs.items()}
        
        outputs = self.model.generate(
            **inputs,
            max_length=max_len,
            num_beams=num_beams,
            early_stopping=True,
        )
        
        return self.tokenizer.decode(outputs[0], skip_special_tokens=True)
    
    def simplify_with_preservation_check(self, text: str, max_length: Optional[int] = None) -> Dict:
        simplified = self.simplify(text, max_length)
        
        source_elements = extract_critical_elements(text)
        output_elements = extract_critical_elements(simplified)
        missing = source_elements - output_elements
        
        return {
            "original": text,
            "simplified": simplified,
            "preserved": {
                "dates": list(output_elements.dates & source_elements.dates),
                "legal_terms": list(output_elements.legal_terms & source_elements.legal_terms),
                "conditions": list(output_elements.conditions & source_elements.conditions),
            },
            "missing": {
                "dates": list(missing.dates),
                "legal_terms": list(missing.legal_terms),
                "conditions": list(missing.conditions),
            },
            "preservation_rate": 1 - (len(missing) / max(len(source_elements), 1)),
        }
