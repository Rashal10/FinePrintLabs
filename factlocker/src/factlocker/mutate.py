"""Plant one realistic error in a good rewrite, to measure whether the checker notices."""

import re
from dataclasses import dataclass
from typing import Callable, Dict, List, Optional

from .compare import _same_value
from .facts import Fact, clean, extract, sentences
from .words import parse_number


@dataclass
class Mutation:
    kind: str
    text: str
    before: str
    after: str
    start: int = 0  # where the edit sits in the new text


def _replace(text: str, start: int, end: int, new: str, kind: str) -> Mutation:
    return Mutation(kind, text[:start] + new + text[end:], text[start:end], new, start)


def _shared(source: str, rewrite: str, kind: str) -> List[Fact]:
    originals = extract(source)
    return [f for f in extract(rewrite) if f.kind == kind and any(_same_value(o, f) for o in originals)]


_DIGITS = re.compile(r"\d+(?:,\d{3})*(?:\.\d+)?")


def _scale(fact: Fact, change: Callable[[float], float]) -> Optional[str]:
    match = _DIGITS.search(fact.text)
    if not match:
        return None
    value = change(parse_number(match.group()))
    number = f"{value:,.2f}".replace(".00", "") if value >= 1000 else f"{value:g}"
    return fact.text[:match.start()] + number + fact.text[match.end():]


def _numeric(kind: str, name: str, change: Callable[[float], float]):
    def mutate(source: str, rewrite: str) -> List[Mutation]:
        out = []
        for fact in _shared(source, rewrite, kind):
            new = _scale(fact, change)
            if new and new != fact.text:
                out.append(_replace(rewrite, fact.start, fact.end, new, name))
        return out
    return mutate


_MONTHS = ("January February March April May June July August September October November December").split()


def _date_shift(source: str, rewrite: str) -> List[Mutation]:
    out = []
    for fact in _shared(source, rewrite, "date"):
        for i, month in enumerate(_MONTHS):
            if month.lower() in fact.text.lower():
                new = re.sub(month, _MONTHS[(i + 1) % 12], fact.text, flags=re.I)
                out.append(_replace(rewrite, fact.start, fact.end, new, "date_shifted"))
                break
        else:
            match = re.search(r"\d+", fact.text)
            if match and fact.value[0] == "ymd":
                new = fact.text[:match.start()] + str(int(match.group()) % 12 + 1) + fact.text[match.end():]
                out.append(_replace(rewrite, fact.start, fact.end, new, "date_shifted"))
    return out


def _unit_swap(source: str, rewrite: str) -> List[Mutation]:
    swap = {"day": "week", "week": "month", "month": "year", "year": "month", "hour": "day"}
    out = []
    for fact in _shared(source, rewrite, "duration"):
        new = re.sub(r"(hour|day|week|month|year)", lambda m: swap[m.group().lower()], fact.text, count=1, flags=re.I)
        out.append(_replace(rewrite, fact.start, fact.end, new, "unit_changed"))
    return out


def _words(name: str, *rules):
    """Rewrite each match of each (pattern, replacement) rule, one at a time."""
    compiled = [(re.compile(p, re.I), r) for p, r in rules]

    def mutate(source: str, rewrite: str) -> List[Mutation]:
        out, taken = [], set()
        for pattern, replacement in compiled:
            for m in pattern.finditer(clean(rewrite)):
                if taken & set(range(m.start(), m.end())):
                    continue  # "more than" inside "no more than" is one phrase
                taken.update(range(m.start(), m.end()))
                new = m.expand(replacement)
                if m.group()[0].isupper():
                    new = new[0].upper() + new[1:]
                out.append(_replace(rewrite, m.start(), m.end(), new, name))
        return out
    return mutate


_negation_dropped = _words(
    "negation_dropped", (r"\b(must|may|shall|should|will|would|could|is|are|do|does) not\b(?! (?:need|have|required))", r"\1"),
    (r"\bcannot\b|\bcan't\b", "can"), (r"\bwon't\b", "will"), (r"\b(is|are|do|does)n't\b(?! (?:need|have|required))", r"\1"),
    (r"\bnon-?refundable\b", "refundable"), (r"\bnever\b", "always"))
_negation_added = _words(
    "negation_added", (r"\b(must|will|should)\b(?! not)", r"\1 not"), (r"\bcan\b(?! not|')", "cannot"))
_weakened = _words(
    "must_became_may", (r"\bmust\b(?! not)", "may"), (r"(?<!not )(?<!n't )\b(?:have|need) to\b", "can"), (r"\b(is|are) required to\b", r"\1 allowed to"))
_bound_flipped = _words(
    "limit_flipped", (r"\bat least\b", "at most"), (r"\bat most\b", "at least"), (r"\bup to\b(?=\s+(?:an?\s+|the\s+)?[$\d])", "at least"),
    (r"\bno more than\b", "no less than"), (r"\bno less than\b", "no more than"), (r"\bmore than\b", "less than"),
    (r"\bless than\b", "more than"))


def _exception_dropped(source: str, rewrite: str) -> List[Mutation]:
    out = []
    for m in re.finditer(r",?\s+(?:unless|except)\b[^.;]*(?=[.;]|$)", clean(rewrite), re.I):
        out.append(_replace(rewrite, m.start(), m.end(), "", "exception_dropped"))
    return out


_PARTIES = [("tenant", "landlord"), ("employee", "employer"), ("buyer", "seller"), ("borrower", "lender"), ("you", "we")]


def _parties_swapped(source: str, rewrite: str) -> List[Mutation]:
    out = []
    for start, end in sentences(clean(rewrite)):
        sentence = rewrite[start:end]
        for a, b in _PARTIES:
            other = {a: b, b: a}
            subject = re.search(rf"\b({a}|{b})(?=\s+(?:must|shall|may|can|cannot|will|have to|need to)\b)", sentence, re.I)
            if not subject or not re.search(rf"\b(?:{a}|{b}|us|our|your)\b", sentence[subject.end():], re.I):
                continue

            def flip(m):
                word = m.group()
                new = {"us": "you", "our": "your", "your": "our"}.get(word.lower()) or other[word.lower()]
                verb = re.match(r"\s+(?:are|were|do|did|can|must|may|will|have|get|got|want|need|ask|think|join|finish|receive|use)\b", sentence[m.end():])
                if new == "we" and m.start() > subject.start() and not verb:
                    new = "us"
                return new.capitalize() if word[0].isupper() else new
            new = re.sub(rf"\b(?:{a}|{b}{'|us|our|your' if a == 'you' else ''})\b", flip, sentence, flags=re.I)
            out.append(_replace(rewrite, start, end, new, "parties_swapped"))
            break
    return out


def _values_swapped(source: str, rewrite: str) -> List[Mutation]:
    out = []
    for kind in ("money", "duration", "percent"):
        facts = _shared(source, rewrite, kind)
        for a, b in zip(facts, facts[1:]):
            if a.value != b.value:
                text = rewrite[:a.start] + b.text + rewrite[a.end:b.start] + a.text + rewrite[b.end:]
                out.append(Mutation("values_swapped", text, f"{a.text} / {b.text}", f"{b.text} / {a.text}", a.start))
    return out


def _invented(source: str, rewrite: str) -> List[Mutation]:
    extra = " You must also pay an $83 processing fee."
    return [Mutation("invented_fact", rewrite.rstrip() + extra, "", extra.strip(), len(rewrite.rstrip()) + 1)]


MUTATIONS: Dict[str, Callable[[str, str], List[Mutation]]] = {
    "amount_times_10": _numeric("money", "amount_times_10", lambda v: v * 10),
    "amount_nudged": _numeric("money", "amount_nudged", lambda v: v + max(1, round(v * 0.1))),
    "percent_changed": _numeric("percent", "percent_changed", lambda v: v + 5),
    "period_changed": _numeric("duration", "period_changed", lambda v: v + max(1, round(v * 0.5))),
    "unit_changed": _unit_swap,
    "date_shifted": _date_shift,
    "negation_dropped": _negation_dropped,
    "negation_added": _negation_added,
    "must_became_may": _weakened,
    "limit_flipped": _bound_flipped,
    "exception_dropped": _exception_dropped,
    "parties_swapped": _parties_swapped,
    "values_swapped": _values_swapped,
    "invented_fact": _invented,
}


def mutate(source: str, rewrite: str) -> List[Mutation]:
    """Every single-error version of the rewrite."""
    return [m for rule in MUTATIONS.values() for m in rule(source, rewrite) if m.text != rewrite]
