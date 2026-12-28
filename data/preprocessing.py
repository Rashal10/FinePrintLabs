"""Clinical text preprocessing: masking identifiers and finding sections."""

import re

# Every name we recognize, mapped to one spelling.
SECTION_NAMES = {
    "chief complaint": "chief complaint",
    "cc": "chief complaint",
    "history of present illness": "history of present illness",
    "hpi": "history of present illness",
    "past medical history": "past medical history",
    "pmh": "past medical history",
    "past surgical history": "past surgical history",
    "psh": "past surgical history",
    "medications": "medications",
    "home medications": "medications",
    "meds": "medications",
    "medications on admission": "medications",
    "allergies": "allergies",
    "social history": "social history",
    "sh": "social history",
    "family history": "family history",
    "fh": "family history",
    "physical exam": "physical examination",
    "physical examination": "physical examination",
    "pe": "physical examination",
    "vital signs": "vital signs",
    "vitals": "vital signs",
    "laboratory": "laboratory",
    "labs": "laboratory",
    "lab data": "laboratory",
    "laboratory data": "laboratory",
    "imaging": "imaging",
    "radiology": "imaging",
    "assessment": "assessment",
    "assessment and plan": "assessment and plan",
    "a/p": "assessment and plan",
    "hospital course": "hospital course",
    "brief hospital course": "hospital course",
    "discharge diagnosis": "discharge diagnosis",
    "discharge diagnoses": "discharge diagnosis",
    "discharge medications": "discharge medications",
    "medications on discharge": "discharge medications",
    "discharge instructions": "discharge instructions",
    "discharge condition": "discharge condition",
    "discharge disposition": "discharge disposition",
    "followup": "follow-up",
    "follow up": "follow-up",
    "follow-up": "follow-up",
}

# A header starts its line. Names we don't know still end the section before them,
# as long as they look like a header: ALL CAPS, or alone on the line.
_HEADER = re.compile(
    r"^[ \t]*(?:(?P<known>" + "|".join(sorted(map(re.escape, SECTION_NAMES), key=len, reverse=True)) + r")"
    r"|(?P<caps>(?-i:[A-Z][A-Z /&()\-]{3,60}))|(?P<alone>(?-i:[A-Z])[a-z /&()\-]{2,60}(?=:[ \t]*$)))[ \t]*:",
    re.I | re.M,
)

_MASKS = [
    (r"\[\*\*[^\]]*\*\*\]", "[REDACTED]"),
    (r"(?<!\d)\d{4}-\d{1,2}-\d{1,2}(?!\d)", "[DATE]"),
    (r"(?<!\d)\d{1,2}/\d{1,2}/(?:\d{4}|\d{2})(?!\d)", "[DATE]"),
    (r"(?<!\d)\d{3}-\d{2}-\d{4}(?!\d)", "[SSN]"),
    (r"(?<![\d.])(?:\+?1[-. ])?(?:\(\d{3}\) ?|\d{3}[-. ])\d{3}[-. ]\d{4}(?!\d)", "[PHONE]"),
    (r"(?<![\d.,])\d{7,}(?![\d,]|\.\d)", "[ID]"),  # record and account numbers
]
_MASKS = [(re.compile(pattern), label) for pattern, label in _MASKS]


class ClinicalTextPreprocessor:
    """Masks identifiers and tidies whitespace. This is not a certified de-identification tool."""

    def preprocess(self, text: str) -> str:
        if not isinstance(text, str):
            return ""
        for pattern, label in _MASKS:
            text = pattern.sub(label, text)
        lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.split("\n")]
        return re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()

    def split_sections(self, text: str) -> list[tuple[str, int, int, int]]:
        """(name, header start, content start, end) for each section, in order."""
        hits = list(_HEADER.finditer(text))
        out = []
        for i, hit in enumerate(hits):
            raw = (
                re.sub(r"\s+", " ", hit.group("known") or hit.group("caps") or hit.group("alone"))
                .strip()
                .lower()
            )
            end = hits[i + 1].start() if i + 1 < len(hits) else len(text)
            out.append((SECTION_NAMES.get(raw, raw), hit.start(), hit.end(), end))
        return out

    def take_sections(self, text: str, names: list[str]) -> tuple[str, str]:
        """Move the named sections out of the note. Returns (the rest, the sections)."""
        rest, taken, last = [], [], 0
        for name, start, content, end in self.split_sections(text):
            if name in names and text[content:end].strip():
                rest.append(text[last:start])
                last = end
                taken.append(f"{name.title()}: {text[content:end].strip()}")
        rest.append(text[last:])
        return self.preprocess("\n".join(rest)), self.preprocess("\n\n".join(taken))
