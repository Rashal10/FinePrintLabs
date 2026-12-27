from typing import Dict, List

import torch
import torch.nn.functional as F


def section_weighted_loss(
    logits: torch.Tensor,
    labels: torch.Tensor,
    section_types: List[str],
    section_weights: Dict[str, float],
) -> torch.Tensor:
    """Cross-entropy per example, scaled by how much that example's section matters."""
    per_token = F.cross_entropy(logits.transpose(1, 2), labels, ignore_index=-100, reduction="none")
    counts = (labels != -100).sum(dim=1).clamp(min=1)
    per_example = per_token.sum(dim=1) / counts
    weights = torch.tensor(
        [section_weights.get(s, 1.0) for s in section_types], dtype=per_example.dtype, device=per_example.device
    )
    return (per_example * weights).mean()
