import json
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Union

import torch
from torch.utils.data import Dataset

from ..extractors import SectionParser


@dataclass
class SimplificationExample:
    source: str
    target: str
    section_type: str = "general"


class SimplificationDataset(Dataset):
    """Pairs that don't fit the model are left out and counted, never cut off:
    a shortened pair would teach the model to drop facts."""

    def __init__(self, data_path: Union[str, Path], tokenizer, max_length: int = 512):
        self.tokenizer = tokenizer
        self.max_length = max_length
        self.section_parser = SectionParser()

        loaded = self._load_data(Path(data_path))
        self.examples = [ex for ex in loaded if self._fits(ex)]
        self.n_skipped = len(loaded) - len(self.examples)
        if self.n_skipped:
            print(f"Skipped {self.n_skipped} of {len(loaded)} examples in {data_path}: longer than {max_length} tokens.")
        if not self.examples:
            raise ValueError(f"No usable examples in {data_path}.")

    def _load_data(self, path: Path) -> List[SimplificationExample]:
        with open(path, encoding="utf-8") as f:
            rows = [json.loads(line) for line in f if line.strip()] if path.suffix == ".jsonl" else json.load(f)
        return [
            SimplificationExample(
                source=row["source"],
                target=row["target"],
                section_type=row.get("section_type") or self.section_parser.classify_section(row["source"]),
            )
            for row in rows
        ]

    def _fits(self, example: SimplificationExample) -> bool:
        return all(
            len(self.tokenizer(text)["input_ids"]) <= self.max_length
            for text in (f"simplify: {example.source}", example.target)
        )

    def __len__(self):
        return len(self.examples)

    def _encode(self, text: str) -> Dict[str, torch.Tensor]:
        return self.tokenizer(text, max_length=self.max_length, padding="max_length", truncation=True, return_tensors="pt")

    def __getitem__(self, idx: int) -> Dict:
        example = self.examples[idx]
        source_enc = self._encode(f"simplify: {example.source}")
        target_enc = self._encode(example.target)

        # -100 is ignored by the cross-entropy loss, so padding isn't trained on
        labels = target_enc["input_ids"].masked_fill(target_enc["attention_mask"] == 0, -100)

        return {
            "input_ids": source_enc["input_ids"].squeeze(0),
            "attention_mask": source_enc["attention_mask"].squeeze(0),
            "labels": labels.squeeze(0),
            "source_text": example.source,
            "section_type": example.section_type,
        }


def collate_fn(batch: List[Dict]) -> Dict:
    out = {k: torch.stack([x[k] for x in batch]) for k in ("input_ids", "attention_mask", "labels")}
    out.update({k: [x[k] for x in batch] for k in ("source_text", "section_type")})
    return out


def create_dummy_dataset(path: Union[str, Path], n_examples: int = 100):
    examples = []
    
    templates = [
        {
            "source": "The applicant shall submit Form 1040-EZ no later than April 15, 2024, "
                     "unless a valid extension has been filed pursuant to Section 6081.",
            "target": "Submit Form 1040-EZ by April 15, 2024. You can file for an extension under Section 6081.",
        },
        {
            "source": "Notwithstanding any provision to the contrary herein, the payment must be "
                     "received within 30 business days of the invoice date.",
            "target": "Pay within 30 business days of the invoice date. This overrides other terms.",
        },
        {
            "source": "In accordance with the regulations set forth in Title 26, the taxpayer is "
                     "hereby required to maintain records for a period of not less than 7 years.",
            "target": "Keep your records for at least 7 years, as required by Title 26.",
        },
    ]
    
    for i in range(n_examples):
        template = templates[i % len(templates)]
        examples.append({
            "source": template["source"],
            "target": template["target"],
        })
    
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    
    with open(path, "w", encoding="utf-8") as f:
        for ex in examples:
            f.write(json.dumps(ex) + "\n")
    
    print(f"Created dummy dataset at {path} with {n_examples} examples")
