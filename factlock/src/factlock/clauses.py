"""Split text into clauses and read who must, may or must not do what."""

import re
from dataclasses import dataclass
from typing import List, Optional

from .facts import clean, sentences
from .words import GENERIC, content_stems, role_in

# "no later than" sets a limit; it does not forbid anything. Blank such phrases out first.
_LIMITS = re.compile(
    r"\b(?:no|not)\s+(?:be\s+)?(?:later|earlier|sooner|more|less|fewer|greater|longer|shorter|over|above|under)\s*(?:than)?\b"
    r"|\bnot\s+(?:to\s+)?exceed(?:ing)?\b|\b(?:can't|cannot|never)\s+(?:exceed|be\s+(?:more|less|over|under)(?:\s+than)?)\b"
    r"|\bnot\s+(?:only|limited\s+to|necessarily)\b|\bwhether\s+or\s+not\b|\bnotwithstanding\b"
    r"|\bif\s+not\b|\bor\s+not\b", re.I)

_FORCES = [
    ("free", r"\b(?:(?:do|does|did|is|are|will|shall|would)(?:n't|\s+not)\s+(?:need|have|required|obligated|obliged|be\s+required|be\s+obligated)(?:\s+to)?"
             r"|(?:need|needn't)\s+not\b|needn't|not\s+(?:required|obligated|obliged|mandatory|necessary)(?:\s+to)?|(?:no|without)\s+(?:need|obligation|duty)\s+to|optional)\b"),
    ("forbid", r"\b(?:(?:shall|must|may|can|could|should|will|would)\s+(?:not|never|under\s+no\s+circumstances)|can't|cannot|won't|mustn't|shouldn't|shan't|couldn't"
               r"|(?:is|are|be)\s+(?:not|never)\s+(?:allowed|permitted|eligible|entitled|authorized)(?:\s+to)?|(?:isn't|aren't)\s+(?:allowed|permitted|eligible|entitled|authorized)(?:\s+to)?"
               r"|(?:is|are)\s+(?:strictly\s+)?(?:prohibited|forbidden|barred|banned)(?:\s+from)?|prohibited\s+from|unlawful\s+to|illegal\s+to"
               r"|no\s+(?=\w+\s+(?:shall|must|may|can|will)\b))"),
    ("may", r"\b(?:(?:shall|will)\s+(?:also\s+)?(?:have\s+the\s+(?:right|option)|be\s+(?:entitled|permitted|allowed|eligible))(?:\s+to)?|(?:reserves?|retains?)\s+the\s+right\s+to|may|can|could|might|(?:is|are)\s+(?:allowed|permitted|entitled|eligible|authorized|free)(?:\s+to)?|ha(?:s|ve)\s+the\s+(?:right|option)\s+to|(?:is|are)\s+able\s+to)\b"),
    ("must", r"\b(?:shall|must|(?:is|are|be)\s+(?:hereby\s+|also\s+)?(?:required|obligated|obliged)(?:\s+to)?|ha(?:s|ve)\s+to|needs?\s+to|agrees?\s+to|(?:is|are)\s+responsible\s+for|(?:is|are)\s+(?:mandatory|required)|requires?)\b"),
    ("should", r"\b(?:should|ought\s+to|(?:is|are)\s+(?:encouraged|advised|recommended)(?:\s+to)?)\b"),
    ("will", r"(?:\b(?:will|would)|'ll)\b"),
    ("not", r"\b(?:(?:failure|fails?|failed|failing|neglects?|refus(?:es?|al))\s+to|(?:is|are|was|were|be|been|do|does|did|has|have|had)\s+(?:not|never)|(?:is|are|was|were|do|does|did|has|have|had)n't|never|not|non(?=-)|no(?=\s+[a-z])|nor|neither)\b"),
]
_FORCE_RX = re.compile("|".join(f"(?P<{name}>{rx})" for name, rx in _FORCES), re.I)

_MARKERS = [
    ("exception", r"\b(?:unless|except(?:\s+(?:where|when|if|that|for|as|in|with|to))?|other\s+than|excluding|but\s+not|does\s+not\s+apply|doesn't\s+apply|exempt)\b"),
    ("only", r"\b(?:only\s+(?:if|when|after|with|where)|provided(?:\s*,?\s*however\s*,?)?\s+that|provided\s+(?=you|the)|on\s+condition\s+that|as\s+long\s+as|so\s+long\s+as|only)\b"),
    ("if", r"\b(?:if|in\s+the\s+event(?:\s+(?:that|of))?|in\s+case(?:\s+of)?|whenever|when|where|should\s+(?=you|the))\b"),
]
_MARKER_RX = re.compile("|".join(f"(?P<{name}>{rx})" for name, rx in _MARKERS), re.I)
# Words that express an exception or condition without a formal marker.
SOFT_MARKERS = re.compile(r"\b(?:unless|except|only|if|when|but|however|without|until|as long as|otherwise|instead|exempt|excluding|other than|even|no matter|regardless)\b", re.I)

_LIMITED = re.compile(r"\b(?:only|unless|except|until|but|without|other than)\b", re.I)

# Negative ideas that are not spelled "not".
NEGATIVE = re.compile(
    r"\b(?:not|no|never|none|nor|neither|without|cannot|unable|lacks?|fail\w*|refus\w*|den(?:y|ied|ies|ial)|reject\w*|declin\w*|prohibit\w*|forbid\w*|"
    r"forbidden|bann?ed|barred|illegal|unlawful|ineligible|invalid|void|waiv\w*|forfeit\w*|los(?:e|es|t|ing)|avoid|un(?:less|paid|used|able|signed|authorized)|"
    r"non|stop\w*|absen\w*|missing|missed|exempt|exclud\w*|except|late|overdue|nobody)\b|n't\b", re.I)

_CLAUSE_BREAK = re.compile(
    r",\s+(?!\d{4}\b)|:\s+|\s+-\s+|\(|\)|\s+(?=(?:unless|except|provided\s+that|but|however|whereas|if|when|because)\b)"
    r"|\s+(?=(?:and|or)\s+(?:\w+\s+){0,3}?(?:shall|must|may|can|cannot|will|should|do\s+not|don't|has\s+to|have\s+to)\b)", re.I)


@dataclass
class Clause:
    """One statement: its force, the words it is about, and where it sits."""
    force: str              # must, forbid, free, may, should, will, not, plain
    start: int
    end: int
    sentence: tuple
    stems: frozenset
    head: Optional[str]     # the main action, such as "pay"
    role: Optional[str]     # who the statement is about, when named
    recipient: Optional[str]  # the other party: "pay the landlord"
    negative: bool          # contains any negative idea
    denies: bool            # the action itself is negative: "must avoid", "is void"
    soft: bool              # contains a condition or exception word
    limited: bool           # "only", "unless" and similar, which can carry a hidden "not"

    @property
    def negated(self) -> bool:
        return self.force in ("forbid", "not")


@dataclass
class Condition:
    kind: str               # exception, only, if
    start: int
    end: int
    stems: frozenset


def _mask(text: str) -> str:
    return _LIMITS.sub(lambda m: "~" * len(m.group()), text)


def _recipient(action: str, actor: Optional[str]) -> Optional[str]:
    for match in re.finditer(r"(?<!by )(?<!by the )\b(?:the\s+)?([a-z]+)\b", action[:120], re.I):
        role = role_in(match.group(1))
        if role and role != actor:
            return role
    return None


def _agent(action: str) -> Optional[str]:
    match = re.search(r"\bby\s+((?:the\s+|a\s+|an\s+|your\s+)?\w+)", action)
    return role_in(match.group(1)) if match else None


def read_clauses(text: str) -> List[Clause]:
    text = _mask(clean(text))
    out: List[Clause] = []
    for s_start, s_end in sentences(text):
        cuts = [s_start] + [m.end() for m in _CLAUSE_BREAK.finditer(text, s_start, s_end)] + [s_end]
        carried = ""  # "The tenant must pay rent, and must keep..." keeps its subject
        for start, end in zip(cuts, cuts[1:]):
            chunk = text[start:end]
            if not content_stems(chunk):
                continue
            hits = list(_FORCE_RX.finditer(chunk))
            # A weak negative right after a modal belongs to that modal.
            hits = [h for i, h in enumerate(hits) if not (i and h.start() - hits[i - 1].end() <= 1 and h.lastgroup in ("not", "will"))]
            if not hits:
                stems = content_stems(chunk)
                out.append(Clause("plain", start, end, (s_start, s_end), frozenset(stems), stems[0],
                                  role_in(chunk), None, bool(NEGATIVE.search(chunk)),
                                  bool(NEGATIVE.search(re.sub(r"\bwithout\b", " ", chunk, flags=re.I))), bool(SOFT_MARKERS.search(chunk)),
                                  bool(_LIMITED.search(chunk))))
                continue
            for i, hit in enumerate(hits):
                left = chunk[hits[i - 1].end() if i else 0:hit.start()]
                right = chunk[hit.end():hits[i + 1].start() if i + 1 < len(hits) else len(chunk)]
                action = content_stems(right)
                subject = content_stems(left)
                # "It is illegal to", "is prohibited": the action may come first.
                stems = frozenset(action + subject)
                if not stems:
                    continue
                if role_in(left):
                    carried = left
                passive = re.match(r"\s*(?:also\s+)?be\s+\w+", right) is not None
                role = (_agent(right) if passive else None) or (None if passive else role_in(left) or role_in(carried))
                begin = start + (hits[i - 1].end() if i else 0)
                finish = start + (hits[i + 1].start() if i + 1 < len(hits) else len(chunk))
                body = text[begin:finish]
                out.append(Clause(hit.lastgroup, begin, finish, (s_start, s_end), stems,
                                  (action or subject)[0], role, _recipient(right, role), bool(NEGATIVE.search(body)),
                                  bool(NEGATIVE.search(" ".join(right.split()[:3])) or re.search(r"\b(?:no|none|nobody|neither)\b", left, re.I)),
                                  bool(SOFT_MARKERS.search(chunk)), bool(_LIMITED.search(chunk))))
    return out


def read_conditions(text: str) -> List[Condition]:
    text = _mask(clean(text))
    out: List[Condition] = []
    for s_start, s_end in sentences(text):
        hits = list(_MARKER_RX.finditer(text, s_start, s_end))
        for i, hit in enumerate(hits):
            limit = hits[i + 1].start() if i + 1 < len(hits) else s_end
            stop = re.compile(r",\s|\)|$").search(text, hit.end(), limit)
            end = stop.start() if stop else limit
            stems = frozenset(content_stems(text[hit.end():end]))
            if stems - GENERIC:
                out.append(Condition(hit.lastgroup, hit.start(), end, stems))
    return out


def similarity(a: frozenset, b: frozenset, head: Optional[str] = None) -> float:
    """Overlap of meaning-bearing words, from 0 to 1. The main action counts extra."""
    def weight(stem: str) -> float:
        base = 0.4 if stem in GENERIC or stem[0].isdigit() else 1.0
        return base + (0.5 if stem == head else 0.0)

    shared = a & b
    if not shared - GENERIC:
        return 0.0
    smaller = min(sum(map(weight, a)), sum(map(weight, b)))
    return sum(map(weight, shared)) / max(smaller, 2.0)
