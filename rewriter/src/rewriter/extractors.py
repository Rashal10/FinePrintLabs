"""Label a passage by what it is about. Finding and comparing facts is FactLocker's job."""

import re

SECTION_PATTERNS = {
    "deadlines": r"deadlines?|due|no later than|not later than|within \w+(?: \(\d+\))? (?:business |calendar |working )?(?:hours?|days?|weeks?|months?|years?)|"
                 r"(?:by|before|until|on or before) (?:the )?(?:\d|january|february|march|april|may \d|june|july|august|september|october|november|december|"
                 r"monday|tuesday|wednesday|thursday|friday|saturday|sunday|end of)",
    "obligations": r"shall|must|required|obligated|duties|duty",
    "penalties": r"penalt(?:y|ies)|fines?|fees?|sanctions?|failure to|forfeit\w*",
    "definitions": r"means|defined as|definitions?|hereinafter|the term",
}
SECTION_TYPES = [*SECTION_PATTERNS, "general"]
_COMPILED = {name: re.compile(rf"\b(?:{pattern})\b", re.I) for name, pattern in SECTION_PATTERNS.items()}


class SectionParser:
    def classify_section(self, text: str) -> str:
        """The type with the most matches; on a tie, the earlier one in SECTION_PATTERNS."""
        scores = {name: len(rx.findall(text)) for name, rx in _COMPILED.items()}
        best = max(scores, key=scores.get)
        return best if scores[best] else "general"
