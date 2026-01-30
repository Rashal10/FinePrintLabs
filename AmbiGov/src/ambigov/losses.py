import torch
import torch.nn as nn
from typing import Dict, Optional

from .extractors import extract_critical_elements


class OmissionPenaltyLoss(nn.Module):
    def __init__(self, penalty_per_element: float = 0.1):
        super().__init__()
        self.penalty = penalty_per_element
    
    def forward(
        self,
        source_text: str,
        output_text: str,
        element_weights: Optional[Dict[str, float]] = None
    ) -> torch.Tensor:
        source_elements = extract_critical_elements(source_text)
        output_elements = extract_critical_elements(output_text)
        missing = source_elements - output_elements
        
        if element_weights is None:
            element_weights = {"dates": 2.0, "legal_terms": 1.0, "conditions": 1.5}
        
        loss = 0.0
        loss += len(missing.dates) * element_weights.get("dates", 1.0)
        loss += len(missing.legal_terms) * element_weights.get("legal_terms", 1.0)
        loss += len(missing.conditions) * element_weights.get("conditions", 1.0)
        
        return torch.tensor(loss * self.penalty, dtype=torch.float, requires_grad=True)


class SectionAwareLoss(nn.Module):
    def __init__(self, section_weights: Optional[Dict[str, float]] = None):
        super().__init__()
        self.section_weights = section_weights or {
            "obligations": 1.5,
            "deadlines": 2.0,
            "penalties": 1.8,
            "definitions": 1.0,
            "general": 0.8,
        }
    
    def get_weight(self, section_type: str) -> float:
        return self.section_weights.get(section_type, 1.0)
    
    def forward(self, base_loss: torch.Tensor, section_type: str) -> torch.Tensor:
        weight = self.get_weight(section_type)
        return base_loss * weight


class LossConstrainedLoss(nn.Module):
    """Combined loss: LM_loss + α * omission_penalty + β * section_scaling"""
    
    def __init__(
        self,
        omission_weight: float = 0.3,
        section_weight: float = 0.2,
        section_weights: Optional[Dict[str, float]] = None,
    ):
        super().__init__()
        
        self.omission_weight = omission_weight
        self.section_loss_weight = section_weight
        
        self.omission_loss = OmissionPenaltyLoss()
        self.section_loss = SectionAwareLoss(section_weights)
    
    def forward(
        self,
        lm_loss: torch.Tensor,
        source_text: str,
        output_text: str,
        section_type: str = "general",
    ) -> Dict[str, torch.Tensor]:
        omission = self.omission_loss(source_text, output_text)
        scaled_lm = self.section_loss(lm_loss, section_type)
        total = scaled_lm + self.omission_weight * omission
        
        return {
            "total": total,
            "lm_loss": lm_loss,
            "scaled_lm_loss": scaled_lm,
            "omission_loss": omission,
            "section_type": section_type,
        }
