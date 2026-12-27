import json
from pathlib import Path
from typing import Dict, List, Optional, Union
from dataclasses import dataclass

import torch
from torch.utils.data import Dataset

from ..extractors import extract_critical_elements, SectionParser


@dataclass
class SimplificationExample:
    source: str
    target: str
    section_type: str = "general"
    critical_elements: Optional[Dict] = None


class SimplificationDataset(Dataset):
    def __init__(
        self,
        data_path: Union[str, Path],
        tokenizer,
        max_length: int = 512,
        extract_elements: bool = True,
    ):
        self.tokenizer = tokenizer
        self.max_length = max_length
        self.extract_elements = extract_elements
        self.section_parser = SectionParser()
        
        self.examples = self._load_data(data_path)
    
    def _load_data(self, path: Union[str, Path]) -> List[SimplificationExample]:
        path = Path(path)
        examples = []
        
        if path.suffix == ".jsonl":
            with open(path) as f:
                for line in f:
                    data = json.loads(line)
                    examples.append(self._create_example(data))
        else:
            with open(path) as f:
                data = json.load(f)
                for item in data:
                    examples.append(self._create_example(item))
        
        return examples
    
    def _create_example(self, data: Dict) -> SimplificationExample:
        source = data["source"]
        target = data["target"]
        
        section_type = data.get("section_type")
        if section_type is None:
            section_type = self.section_parser.classify_section(source)
        
        critical = None
        if self.extract_elements:
            elements = extract_critical_elements(source)
            critical = {
                "dates": list(elements.dates),
                "legal_terms": list(elements.legal_terms),
                "conditions": list(elements.conditions),
            }
        
        return SimplificationExample(
            source=source,
            target=target,
            section_type=section_type,
            critical_elements=critical,
        )
    
    def __len__(self):
        return len(self.examples)
    
    def __getitem__(self, idx: int) -> Dict:
        example = self.examples[idx]
        source_text = f"simplify: {example.source}"
        
        source_enc = self.tokenizer(
            source_text,
            max_length=self.max_length,
            padding="max_length",
            truncation=True,
            return_tensors="pt",
        )
        
        target_enc = self.tokenizer(
            example.target,
            max_length=self.max_length,
            padding="max_length",
            truncation=True,
            return_tensors="pt",
        )
        
        # -100 is ignored by the cross-entropy loss, so padding isn't trained on
        labels = target_enc["input_ids"].masked_fill(target_enc["attention_mask"] == 0, -100)
        
        return {
            "input_ids": source_enc["input_ids"].squeeze(0),
            "attention_mask": source_enc["attention_mask"].squeeze(0),
            "labels": labels.squeeze(0),
            "source_text": example.source,
            "section_type": example.section_type,
            "critical_elements": example.critical_elements,
        }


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
    
    with open(path, "w") as f:
        for ex in examples:
            f.write(json.dumps(ex) + "\n")
    
    print(f"Created dummy dataset at {path} with {n_examples} examples")
