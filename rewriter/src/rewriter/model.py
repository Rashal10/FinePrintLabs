from typing import Dict, List, Optional

import torch
import torch.nn as nn
from factlocker import check
from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

from .config import Config
from .data.preprocessing import split_to_fit
from .losses import section_weighted_loss

PREFIX = "simplify: "


class SimplificationModel(nn.Module):
    def __init__(self, config: Config):
        super().__init__()
        self.config = config
        self.model = AutoModelForSeq2SeqLM.from_pretrained(config.model.name)
        self.tokenizer = AutoTokenizer.from_pretrained(config.model.name)

    def forward(
        self,
        input_ids: torch.Tensor,
        attention_mask: torch.Tensor,
        labels: Optional[torch.Tensor] = None,
        section_types: Optional[List[str]] = None,
    ) -> Dict[str, torch.Tensor]:
        outputs = self.model(input_ids=input_ids, attention_mask=attention_mask, labels=labels)
        loss = outputs.loss
        if labels is not None and section_types is not None:
            loss = section_weighted_loss(outputs.logits, labels, section_types, self.config.section_weights)
        return {"loss": loss, "lm_loss": outputs.loss, "logits": outputs.logits}

    @torch.no_grad()
    def generate(self, input_ids: torch.Tensor, attention_mask: torch.Tensor, num_beams: int = 1) -> List[str]:
        ids = self.model.generate(
            input_ids=input_ids, attention_mask=attention_mask,
            max_new_tokens=self.config.model.max_length, num_beams=num_beams, do_sample=False,
        )
        return self.tokenizer.batch_decode(ids, skip_special_tokens=True)

    def simplify(self, text: str, num_beams: int = 4) -> str:
        """Simplify a document of any length, piece by piece.

        A sentence too long for the model is returned unchanged rather than cut off.
        """
        limit = self.config.model.max_length
        fits = lambda piece: len(self.tokenizer(PREFIX + piece)["input_ids"]) <= limit
        device = next(self.model.parameters()).device
        out = []
        for piece, ok in split_to_fit(text, fits):
            if not ok:
                print(f"Left one sentence unchanged: it is longer than {limit} tokens.")
                out.append(piece)
                continue
            inputs = self.tokenizer(PREFIX + piece, return_tensors="pt")
            out += self.generate(inputs["input_ids"].to(device), inputs["attention_mask"].to(device), num_beams)
        return "\n\n".join(out)

    def simplify_and_check(self, text: str) -> Dict:
        """Simplify, then compare the facts with FactLocker."""
        simplified = self.simplify(text)
        return {"original": text, "simplified": simplified, "report": check(text, simplified)}
