import re
from typing import List, Tuple
from dataclasses import dataclass


@dataclass 
class Section:
    text: str
    section_type: str
    start_idx: int
    end_idx: int


def normalize_whitespace(text: str) -> str:
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def preserve_critical_formatting(text: str) -> str:
    date_pattern = r"\b(\d{1,2}[/\-]\d{1,2}[/\-]\d{2,4})\b"
    text = re.sub(date_pattern, r"<<DATE:\1>>", text)
    
    money_pattern = r"(\$[\d,]+(?:\.\d{2})?)"
    text = re.sub(money_pattern, r"<<MONEY:\1>>", text)
    
    return text


def restore_critical_formatting(text: str) -> str:
    text = re.sub(r"<<DATE:([^>]+)>>", r"\1", text)
    text = re.sub(r"<<MONEY:([^>]+)>>", r"\1", text)
    return text


def split_into_sections(text: str) -> List[Section]:
    sections = []
    
    pattern = r"(?:^|\n)(\d+\.)\s+"
    parts = re.split(pattern, text)
    
    if len(parts) > 2:
        current_idx = 0
        for i in range(1, len(parts), 2):
            section_num = parts[i]
            section_text = parts[i + 1] if i + 1 < len(parts) else ""
            
            section_type = _classify_section(section_text)
            sections.append(Section(
                text=f"{section_num} {section_text}".strip(),
                section_type=section_type,
                start_idx=current_idx,
                end_idx=current_idx + len(section_text),
            ))
            current_idx += len(section_text) + len(section_num) + 1
    else:
        paragraphs = re.split(r"\n\s*\n", text)
        current_idx = 0
        
        for para in paragraphs:
            para = para.strip()
            if para:
                section_type = _classify_section(para)
                sections.append(Section(
                    text=para,
                    section_type=section_type,
                    start_idx=current_idx,
                    end_idx=current_idx + len(para),
                ))
            current_idx += len(para) + 2
    
    return sections


def _classify_section(text: str) -> str:
    text_lower = text.lower()
    
    if any(w in text_lower for w in ["deadline", "due", "by", "before", "no later"]):
        return "deadlines"
    if any(w in text_lower for w in ["shall", "must", "required", "obligated"]):
        return "obligations"
    if any(w in text_lower for w in ["penalty", "fine", "fee", "failure"]):
        return "penalties"
    if any(w in text_lower for w in ["means", "defined", "hereinafter"]):
        return "definitions"
    
    return "general"


def preprocess_document(text: str) -> Tuple[str, List[Section]]:
    text = normalize_whitespace(text)
    text = preserve_critical_formatting(text)
    sections = split_into_sections(text)
    text = restore_critical_formatting(text)
    
    return text, sections
