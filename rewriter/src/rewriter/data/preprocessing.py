"""Split a document into sections without losing or moving any text."""

import re
from dataclasses import dataclass
from typing import Callable, List, Tuple

from factlocker.facts import sentences

from ..extractors import SectionParser


@dataclass
class Section:
    text: str
    section_type: str
    start_idx: int  # document[start_idx:end_idx] == text
    end_idx: int


def normalize_whitespace(text: str) -> str:
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def _spans(text: str, breaks: List[int]) -> List[Tuple[int, int]]:
    edges = sorted({0, len(text), *breaks})
    out = []
    for start, end in zip(edges, edges[1:]):
        chunk = text[start:end]
        if chunk.strip():
            out.append((start + len(chunk) - len(chunk.lstrip()), start + len(chunk.rstrip())))
    return out


def split_into_sections(text: str) -> List[Section]:
    """Numbered sections ("1. ...") if there are any, otherwise paragraphs. Text before section 1 is kept."""
    breaks = [m.start("number") for m in re.finditer(r"(?:^|\n)[ \t]*(?P<number>\d+\.)\s+", text)]
    if not breaks:
        breaks = [m.end() for m in re.finditer(r"\n\s*\n", text)]
    classify = SectionParser().classify_section
    return [Section(text[a:b], classify(text[a:b]), a, b) for a, b in _spans(text, breaks)]


def split_to_fit(text: str, fits: Callable[[str], bool]) -> List[Tuple[str, bool]]:
    """Cut text into pieces that fit the model, at sentence ends. Returns (piece, whether it fits).

    A single sentence that is too long comes back whole and marked False, so the caller can decide.
    """
    out: List[Tuple[str, bool]] = []
    for section in split_into_sections(text):
        if fits(section.text):
            out.append((section.text, True))
            continue
        current = ""
        for start, end in sentences(section.text):
            sentence = section.text[start:end].strip()
            joined = f"{current} {sentence}".strip()
            if fits(joined):
                current = joined
                continue
            if current:
                out.append((current, True))
            current = sentence
            if not fits(sentence):
                out.append((sentence, False))
                current = ""
        if current:
            out.append((current, True))
    return out


def preprocess_document(text: str) -> Tuple[str, List[Section]]:
    text = normalize_whitespace(text)
    return text, split_into_sections(text)
