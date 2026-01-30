"""Clinical text preprocessing for MIMIC-III notes."""

import re
from typing import Dict, Optional, List


class ClinicalTextPreprocessor:
    """Preprocessor for clinical notes - handles de-id patterns and section extraction."""
    
    SECTION_PATTERNS = [
        r"(?i)(chief complaint|cc):",
        r"(?i)(history of present illness|hpi):",
        r"(?i)(past medical history|pmh):",
        r"(?i)(past surgical history|psh):",
        r"(?i)(medications|home medications|meds):",
        r"(?i)(allergies):",
        r"(?i)(social history|sh):",
        r"(?i)(family history|fh):",
        r"(?i)(physical exam|physical examination|pe):",
        r"(?i)(vital signs|vitals):",
        r"(?i)(laboratory|labs|lab data):",
        r"(?i)(imaging|radiology):",
        r"(?i)(assessment|assessment and plan|a/p):",
        r"(?i)(hospital course|brief hospital course):",
        r"(?i)(discharge diagnosis|discharge diagnoses):",
        r"(?i)(discharge medications|medications on discharge):",
        r"(?i)(discharge instructions):",
        r"(?i)(discharge condition):",
        r"(?i)(discharge disposition):",
        r"(?i)(follow[- ]?up):",
    ]
    
    DEID_PATTERNS = [
        (r"\[\*\*[^\]]*\*\*\]", "[REDACTED]"),
        (r"\d{1,2}/\d{1,2}/\d{2,4}", "[DATE]"),
        (r"\d{3}[-.]?\d{3}[-.]?\d{4}", "[PHONE]"),
        (r"\b\d{3}-\d{2}-\d{4}\b", "[SSN]"),
    ]
    
    def __init__(
        self,
        remove_deid_markers: bool = True,
        normalize_whitespace: bool = True,
        max_length: Optional[int] = None,
    ):
        self.remove_deid_markers = remove_deid_markers
        self.normalize_whitespace = normalize_whitespace
        self.max_length = max_length
    
    def preprocess(self, text: str) -> str:
        if not text or not isinstance(text, str):
            return ""
        
        if self.remove_deid_markers:
            text = self._handle_deid_markers(text)
        
        if self.normalize_whitespace:
            text = self._normalize_whitespace(text)
        
        text = self._normalize_paragraphs(text)
        
        if self.max_length and len(text) > self.max_length:
            text = text[:self.max_length] + "..."
        
        return text.strip()
    
    def _handle_deid_markers(self, text: str) -> str:
        for pattern, replacement in self.DEID_PATTERNS:
            text = re.sub(pattern, replacement, text)
        return text
    
    def _normalize_whitespace(self, text: str) -> str:
        text = text.replace("\t", " ")
        text = re.sub(r" +", " ", text)
        lines = [line.strip() for line in text.split("\n")]
        return "\n".join(lines)
    
    def _normalize_paragraphs(self, text: str) -> str:
        return re.sub(r"\n{3,}", "\n\n", text)
    
    def extract_sections(self, text: str) -> Dict[str, str]:
        sections = {}
        header_positions = []
        
        for pattern in self.SECTION_PATTERNS:
            for match in re.finditer(pattern, text):
                header_name = match.group(1).lower().strip()
                header_positions.append((match.start(), match.end(), header_name))
        
        header_positions.sort(key=lambda x: x[0])
        
        for i, (start, end, name) in enumerate(header_positions):
            section_end = header_positions[i + 1][0] if i + 1 < len(header_positions) else len(text)
            content = text[end:section_end].strip()
            content = self.preprocess(content)
            name = self._normalize_section_name(name)
            if content:
                sections[name] = content
        
        return sections
    
    def _normalize_section_name(self, name: str) -> str:
        name = name.lower().strip()
        mappings = {
            "cc": "chief complaint",
            "hpi": "history of present illness",
            "pmh": "past medical history",
            "psh": "past surgical history",
            "meds": "medications",
            "sh": "social history",
            "fh": "family history",
            "pe": "physical examination",
            "a/p": "assessment and plan",
        }
        return mappings.get(name, name)
    
    def get_summary_sections(self, text: str) -> str:
        sections = self.extract_sections(text)
        priority = [
            "chief complaint", "history of present illness",
            "hospital course", "brief hospital course",
            "assessment and plan", "assessment",
            "discharge diagnosis", "discharge condition",
        ]
        
        parts = []
        for section in priority:
            if section in sections and len(sections[section]) > 20:
                parts.append(f"**{section.title()}**:\n{sections[section]}")
        
        return "\n\n".join(parts)


def clean_text_for_training(text: str, max_length: int = 4000) -> str:
    return ClinicalTextPreprocessor(max_length=max_length).preprocess(text)
