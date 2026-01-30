import re
from dataclasses import dataclass, field
from typing import List, Set


LEGAL_TERMS = {
    "shall", "must", "hereby", "notwithstanding", "pursuant to",
    "in accordance with", "subject to", "provided that", "whereas",
    "therein", "thereof", "whereof", "forthwith", "hereunder",
    "aforementioned", "hereinafter", "witnesseth",
}

CONDITION_PATTERNS = [
    r"\bif\b(?:\s+and\s+only\s+if)?",
    r"\bunless\b",
    r"\bprovided\s+that\b",
    r"\bsubject\s+to\b",
    r"\bin\s+the\s+event\s+(?:that|of)\b",
    r"\bwhere\b(?:\s+applicable)?",
    r"\bwhen(?:ever)?\b",
    r"\bexcept\s+(?:where|when|if)\b",
]

DATE_PATTERNS = [
    r"\b(?:January|February|March|April|May|June|July|August|September|October|November|December|"
    r"Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}\b",
    r"\b\d{1,2}(?:st|nd|rd|th)?\s+(?:January|February|March|April|May|June|July|August|September|"
    r"October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?,?\s+\d{4}\b",
    r"\b\d{1,2}[/\-]\d{1,2}[/\-]\d{2,4}\b",
    r"\b\d{4}[/\-]\d{1,2}[/\-]\d{1,2}\b",
    r"\bwithin\s+\d+\s+(?:business\s+)?(?:days?|weeks?|months?|years?)\b",
    r"\bno\s+later\s+than\b",
    r"\bby\s+(?:the\s+)?(?:end\s+of\s+)?(?:close\s+of\s+business\s+on\s+)?",
    r"\bprior\s+to\b",
    r"\bnot\s+(?:more|less)\s+than\s+\d+\s+(?:days?|weeks?|months?)\b",
]


@dataclass
class CriticalElements:
    dates: Set[str] = field(default_factory=set)
    legal_terms: Set[str] = field(default_factory=set)
    conditions: Set[str] = field(default_factory=set)
    
    def __len__(self):
        return len(self.dates) + len(self.legal_terms) + len(self.conditions)
    
    def __sub__(self, other: "CriticalElements") -> "CriticalElements":
        return CriticalElements(
            dates=self.dates - other.dates,
            legal_terms=self.legal_terms - other.legal_terms,
            conditions=self.conditions - other.conditions,
        )
    
    @property
    def all_elements(self) -> Set[str]:
        return self.dates | self.legal_terms | self.conditions


def extract_dates(text: str) -> Set[str]:
    found = set()
    text_lower = text.lower()
    
    for pattern in DATE_PATTERNS:
        matches = re.findall(pattern, text_lower, re.IGNORECASE)
        found.update(m.strip() for m in matches if m.strip())
    
    return found


def extract_legal_terms(text: str) -> Set[str]:
    found = set()
    text_lower = text.lower()
    
    for term in LEGAL_TERMS:
        if re.search(rf"\b{re.escape(term)}\b", text_lower):
            found.add(term)
    
    return found


def extract_conditions(text: str) -> Set[str]:
    found = set()
    
    for pattern in CONDITION_PATTERNS:
        matches = re.findall(pattern, text, re.IGNORECASE)
        found.update(m.strip().lower() for m in matches if m.strip())
    
    return found


def extract_critical_elements(text: str) -> CriticalElements:
    return CriticalElements(
        dates=extract_dates(text),
        legal_terms=extract_legal_terms(text),
        conditions=extract_conditions(text),
    )


class SectionParser:
    SECTION_KEYWORDS = {
        "obligations": ["shall", "must", "required", "obligated", "duties"],
        "deadlines": ["deadline", "due date", "by", "before", "until", "no later"],
        "penalties": ["penalty", "fine", "fee", "sanction", "failure to"],
        "definitions": ["means", "defined as", "hereinafter", "the term"],
    }
    
    def classify_section(self, text: str) -> str:
        text_lower = text.lower()
        
        scores = {}
        for section_type, keywords in self.SECTION_KEYWORDS.items():
            scores[section_type] = sum(1 for kw in keywords if kw in text_lower)
        
        if max(scores.values()) == 0:
            return "general"
        
        return max(scores, key=scores.get)
    
    def parse(self, text: str) -> List[tuple]:
        chunks = re.split(r"\n\s*\n", text)
        
        sections = []
        for chunk in chunks:
            chunk = chunk.strip()
            if chunk:
                section_type = self.classify_section(chunk)
                sections.append((chunk, section_type))
        
        return sections
