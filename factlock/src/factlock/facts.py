"""Find the facts in a document that a rewrite must not change.

Every fact keeps its exact position in the original text, so a reader can check it.
"""

import re
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple

from .words import NUMBER_WORDS, WORD_NUMBER, content_stems, parse_number


@dataclass
class Fact:
    kind: str                       # date, duration, time, money, percent, reference, contact, number
    value: tuple                    # normalized, so different wordings compare equal
    text: str
    start: int
    end: int
    bound: Optional[str] = None     # "min" (at least, after) or "max" (at most, by)
    per: Optional[str] = None       # money and percentages: per month, per year...
    relation: Optional[str] = None  # durations: "before" or "after" an event
    context: frozenset = field(default_factory=frozenset)  # words nearby
    near: frozenset = field(default_factory=frozenset)     # words in the same phrase
    amount: Optional[float] = None  # the number as written, before units are converted


# One-to-one replacements only, so positions still match the text the user pasted.
_SAME_LENGTH = str.maketrans({"’": "'", "‘": "'", "“": '"', "”": '"', "–": "-", "—": "-",
                              "‑": "-", "\u00a0": " ", "\u2009": " ", "\u202f": " ", "\t": " "})


def clean(text: str) -> str:
    return text.translate(_SAME_LENGTH)


# --- sentences -------------------------------------------------------------------------------

_ABBREVIATIONS = re.compile(
    r"(?:\b(?:sec|no|inc|co|corp|ltd|dept|art|para|pub|mr|mrs|ms|dr|st|vs|etc|approx|ave|fig|"
    r"jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec|e\.g|i\.e|u\.s|a\.m|p\.m|u\.s\.c|c\.f\.r|rs)|\b[a-z])\.$", re.I)
_BREAK = re.compile(r"[.!?]+[\"')\]]*(?=\s|$)|;|\n\s*\n|\n(?=\s*(?:[-*•]|\(?\w{1,2}[.)])\s)|:\s*\n")


def sentences(text: str) -> List[Tuple[int, int]]:
    spans, start = [], 0
    for match in _BREAK.finditer(text):
        end = match.end()
        if match.group()[0] == ".":
            before = text[start:match.start() + 1]
            following = text[end:].lstrip()[:1]
            if re.fullmatch(r"\s*\(?\w{1,3}\.", before):
                continue  # list marker such as "1."
            if _ABBREVIATIONS.search(before) and not (
                    re.search(r"[ap]\.m\.$", before, re.I) and following.isupper()):
                continue
        if text[start:end].strip(" \n;-*•"):
            spans.append((start, end))
        start = end
    if text[start:].strip():
        spans.append((start, len(text)))
    return spans


# --- patterns --------------------------------------------------------------------------------

MONTHS = {name: i for i, names in enumerate((
    "january jan", "february feb", "march mar", "april apr", "may", "june jun", "july jul",
    "august aug", "september sept sep", "october oct", "november nov", "december dec"), 1)
    for name in names.split()}
_MONTH = "(?:" + "|".join(sorted(MONTHS, key=len, reverse=True)) + r")\b\.?"
_WEEKDAY = r"(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)"
_ORDINALS = {"first": 1, "second": 2, "third": 3, "fourth": 4, "last": -1, "1st": 1, "2nd": 2, "3rd": 3, "4th": 4}
_NUM = rf"(?:{WORD_NUMBER}\s*\(\s*(?P<paren>\d+(?:,\d+)*(?:\.\d+)?)\s*\)|(?P<digits>\d+(?:,\d+)*(?:\.\d+)?)|(?P<word>{WORD_NUMBER}))"
_SYMBOL = r"(?:US\$|C\$|A\$|\$|£|€|₹|\bRs\.?|\bINR|\bUSD|\bEUR|\bGBP)"
_CURRENCY = {"$": "USD", "us$": "USD", "usd": "USD", "£": "GBP", "gbp": "GBP", "€": "EUR", "eur": "EUR",
             "₹": "INR", "rs": "INR", "inr": "INR", "c$": "CAD", "a$": "AUD",
             "dollar": "USD", "pound": "GBP", "euro": "EUR", "rupee": "INR"}
_SCALE = {"thousand": 1e3, "k": 1e3, "million": 1e6, "m": 1e6, "billion": 1e9, "bn": 1e9}
_PERIOD = r"(?:hour|day|week|month|quarter|year|annum)"


def _rx(pattern: str):
    return re.compile(pattern, re.I)


_PATTERNS = [
    ("contact", "email", _rx(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")),
    ("contact", "url", _rx(r"\b(?:https?://|www\.)[^\s,;)>\]]*[^\s,;)>\].]|\b[a-z][\w-]*\.(?:gov|org|com|net|edu)(?:/[^\s,;)]*[^\s,;).])?\b")),
    ("contact", "phone", _rx(r"(?<![\d-])(?:\+?1[-. ])?(?:\(\d{3}\)\s*|\d{3}[-. ])\d{3}[-. ]\d{4}(?!\d)")),
    ("reference", "cite", _rx(r"\b(?P<title>\d+)\s+(?P<code>U\.?\s?S\.?\s?C\.?|C\.?\s?F\.?\s?R\.?)\s*(?:§+|sec\.?|section|part)?\s*(?P<id>\d[\w.-]*\w|\d)(?P<sub>(?:\(\w+\))*)")),
    ("reference", "named", _rx(r"(?:\b(?P<label>sections?|sec\.|forms?|title|articles?|part|chapter|clauses?|paragraphs?|notice|schedule|rule|exhibit|appendix|publication|pub\.|regulation)|(?P<sign>§+))\s*(?P<id>[a-z]{0,3}-?\d[\w-]*(?:\.\d[\w-]*)*|[A-Z]{1,3}(?:-\w+)?(?![\w']))(?P<sub>(?:\(\w{1,4}\))*)")),
    ("reference", "para", _rx(r"\b(?:sub)?paragraphs?\s+(?P<sub>(?:\(\w{1,4}\))+)")),
    ("date", "iso", _rx(r"\b(?P<y>\d{4})[-/](?P<m>\d{1,2})[-/](?P<d>\d{1,2})\b")),
    ("date", "slash", _rx(r"\b(?P<a>\d{1,2})[/-](?P<b>\d{1,2})[/-](?P<y>\d{4}|\d{2})\b")),
    ("date", "mdy", _rx(rf"\b(?P<mon>{_MONTH})\s+(?P<d>\d{{1,2}})(?:st|nd|rd|th)?\b(?!\s*[%:])(?:,?\s+(?P<y>\d{{4}})\b)?")),
    ("date", "dmy", _rx(rf"\b(?P<d>\d{{1,2}})(?:st|nd|rd|th)?\s+(?:day\s+)?(?:of\s+)?(?P<mon>{_MONTH})(?:,?\s+(?P<y>\d{{4}})\b)?")),
    ("date", "my", _rx(rf"\b(?P<mon>{_MONTH}),?\s+(?:of\s+)?(?P<y>\d{{4}})\b")),
    ("date", "nth", _rx(rf"\b(?P<n>first|second|third|fourth|last|1st|2nd|3rd|4th)\s+(?P<what>(?:business\s+|working\s+|calendar\s+)?day|{_WEEKDAY})\s+(?:of|in)\s+(?:the\s+|each\s+|every\s+|a\s+|any\s+)?(?:following\s+|next\s+)?(?P<of>{_MONTH}|month|quarter|year|week|term|lease)\b")),
    ("date", "day", _rx(r"(?:(?<=\bby )|(?<=\bon )|(?<=\bbefore )|(?<=\buntil )|(?<=\bafter ))the\s+(?P<d>\d{1,2})(?:st|nd|rd|th)\b|\bthe\s+(?P<d2>\d{1,2})(?:st|nd|rd|th)(?=\s+(?:day\s+)?of\s+(?:each|every|the|any)\s+(?:calendar\s+)?month)")),
    ("date", "month", _rx(rf"(?:(?<=\bby )|(?<=\bin )|(?<=\bbefore )|(?<=\buntil )|(?<=\bafter )|(?<=\bduring )|(?<=\bsince ))(?P<mon>{_MONTH})(?!\s*\d)")),
    ("date", "weekday", _rx(rf"\b(?P<wd>{_WEEKDAY})s?\b")),
    ("money", "symbol", _rx(rf"(?P<cur>{_SYMBOL})\s?(?P<digits>\d+(?:,\d+)*(?:\.\d+)?)(?:\s?(?P<scale>thousand|million|billion|bn|k|m)\b)?")),
    ("money", "words", _rx(rf"\b{_NUM}\s+(?:(?P<scale>thousand|million|billion)\s+)?(?:u\.?s\.?\s+)?(?P<cur>dollar|pound|euro|rupee)s?\b")),
    ("percent", "", _rx(rf"(?:\b{_NUM})\s*(?:%|\bper\s?cent\b|\bpercentage\s+points?\b)")),
    ("duration", "", _rx(rf"\b{_NUM}(?:\s+|-)(?:(?P<q>business|working|calendar|consecutive|full|additional|more)\s+)?(?P<unit>hour|day|week|month|year)(?:s|s'|'s)?\b(?!-)")),
    ("time", "clock", _rx(r"\b(?P<h>\d{1,2})(?::(?P<min>\d{2}))?\s*(?P<ap>a\.?m\b\.?|p\.?m\b\.?)")),
    ("time", "24h", _rx(r"\b(?P<h>[01]?\d|2[0-3]):(?P<min>[0-5]\d)\b")),
    ("time", "word", _rx(r"\b(?P<w>noon|midnight)\b")),
    ("number", "id", _rx(r"\b[a-z]{0,4}\d[\da-z]*(?:-[\da-z]+)+\b")),
    ("number", "", _rx(rf"(?<![\w.,-]){_NUM}(?![\w]|-(?!\w))")),
]


def _number(match) -> float:
    groups = match.groupdict()
    return parse_number(groups.get("paren") or groups.get("digits") or groups.get("word"))


def _month(name: str) -> int:
    return MONTHS[name.lower().rstrip(".")]


def _valid(month: int, day: int) -> bool:
    return 1 <= month <= 12 and 1 <= day <= 31


def _normalize(kind: str, form: str, match) -> Optional[tuple]:
    """The comparable value, or None when the match is not really this kind of fact."""
    g = match.groupdict()
    raw = match.group()
    if kind == "contact":
        value = raw.lower()
        if form == "phone":
            value = re.sub(r"\D", "", value)[-10:]
        elif form == "url":
            value = re.sub(r"^(https?://)?(www\.)?", "", value).rstrip("/")
        return (form, value)
    if kind == "reference":
        sub = (g["sub"] or "").lower()
        if form == "para":
            return ("paragraph", sub)
        if form == "cite":
            return (re.sub(r"[^a-z]", "", g["code"].lower()), g["title"], g["id"].lower() + sub)
        label = "section" if g["sign"] else g["label"].lower().rstrip(".")
        label = {"sec": "section", "pub": "publication"}.get(label, label.rstrip("s"))
        if not re.search(r"\d", g["id"]) and (g["id"] != g["id"].upper() or label in ("notice", "form", "title", "rule", "part")
                                              and len(g["id"]) == 1 and g["id"] in "AI"):
            return None
        return (label, g["id"].lower() + sub)
    if kind == "date":
        if form == "iso":
            y, m, d = int(g["y"]), int(g["m"]), int(g["d"])
            return ("ymd", y, m, d) if _valid(m, d) else None
        if form == "slash":
            a, b, y = int(g["a"]), int(g["b"]), int(g["y"])
            y += 2000 if y < 70 else 1900 if y < 100 else 0
            if _valid(a, b):
                return ("ymd", y, a, b)  # month first, as US documents write it
            return ("ymd", y, b, a) if _valid(b, a) else None
        if form == "nth":
            of = g["of"].lower().rstrip(".")
            return ("nth", _ORDINALS[g["n"].lower()], re.sub(r"\s+", " ", g["what"].lower()), MONTHS.get(of, of))
        if form == "weekday":
            return ("weekday", g["wd"].lower())
        if form == "day":
            day = int(g["d"] or g["d2"])
            return ("ymd", None, None, day) if 1 <= day <= 31 else None
        name = g["mon"]
        if name.lower() == "may" and name[0] == "m":
            return None  # the verb, not the month
        year = int(g["y"]) if g.get("y") else None
        day = int(g["d"]) if g.get("d") else None
        if day is not None and not 1 <= day <= 31:
            return None
        return ("ymd", year, _month(name), day)
    if kind == "money":
        currency = _CURRENCY[g["cur"].lower().rstrip(".")]
        return (currency, round(_number(match) * _SCALE.get((g["scale"] or "").lower(), 1), 2))
    if kind == "percent":
        return (_number(match),)
    if kind == "duration":
        n, unit = _number(match), g["unit"].lower()
        if (g["q"] or "").lower() in ("business", "working"):
            return ("business " + unit, n)
        if unit == "week":
            return ("day", n * 7)
        if unit == "year":
            return ("month", n * 12)
        if unit == "hour" and n % 24 == 0:
            return ("day", n / 24)
        return (unit, n)
    if kind == "time":
        if form == "word":
            return (720 if g["w"].lower() == "noon" else 0,)
        hour, minute = int(g["h"]), int(g["min"] or 0)
        if form == "clock":
            if not 1 <= hour <= 12:
                return None
            hour = hour % 12 + (12 if g["ap"].lower().startswith("p") else 0)
        return (hour * 60 + minute,)
    if form == "id":
        return ("id", raw.lower()) if len(re.sub(r"\D", "", raw)) >= 3 else None
    value = _number(match)
    if g.get("word") and value < 2:
        return None  # "one" is usually a pronoun
    return ("n", value)


# --- qualifiers ------------------------------------------------------------------------------

_BOUNDS = {
    "max": ["no later than", "not later than", "no more than", "not more than", "not exceed", "not to exceed", "not exceeding", "does not exceed",
            "never exceed", "cannot exceed", "can't exceed", "not over", "not longer than", "no longer than", "not greater than",
            "no greater than", "at most", "up to", "a maximum of", "maximum of", "maximum", "max", "within",
            "before", "by", "until", "till", "prior to", "on or before", "less than", "under", "below", "fewer than",
            "capped at", "limited to", "not above", "not be more than", "not be over", "cannot be more than",
            "can't be more than", "not above", "never more than", "cannot be over", "can't be over", "due", "due on", "ends", "ends on", "expires", "expires on", "through"],
    "min": ["not less than", "no less than", "no fewer than", "not fewer than", "no earlier than", "not earlier than",
            "no sooner than", "not below", "never below", "no lower than", "not lower than", "no smaller than", "at least", "a minimum of", "minimum of", "minimum", "more than", "over", "after",
            "exceed", "exceeds", "exceeding", "greater than", "longer than", "above", "on or after", "from",
            "beginning", "beginning on", "starting", "starting on", "starts on", "effective", "since", "older than"],
}
_FILLER = r"(?:period of|initial|first|additional|further|the|a|an|a total of|total of|a period of|approximately|about|midnight on|noon on|close of business on|end of|the end of|as of|on|of)"
_BOUND_RX = [(name, len(phrase), re.compile(rf"\b{re.escape(phrase)}\s+(?:{_FILLER}\s+){{0,2}}[±+]?$", re.I))
             for name, phrases in _BOUNDS.items() for phrase in phrases]
_NEGATED_LIMIT = re.compile(
    r"\b(?:not|cannot|can't|never|won't|in\s+no\s+(?:case|event))\s+(?:(?!(?:if|when|who|that|unless|and|or|because)\b)[\w']+\s+){0,4}?"
    rf"(?:more|less|fewer|greater|longer|later)\s+than\s+(?:{_FILLER}\s+){{0,2}}$", re.I)
_AFTER_BOUND = [("min", re.compile(r"^(?:\s+of\s+age|\s+old)?\s*(?:or|and)\s+(?:more|longer|older|over|later|after|above)\b|^\s*-?\s*minimum\b", re.I)),
                ("max", re.compile(r"^(?:\s+of\s+age|\s+old)?\s*(?:or|and)\s+(?:less|fewer|under|earlier|before|sooner|younger)\b|^\s*(?:max\b|maximum|at most|or below)", re.I))]
_RELATION = [("before", re.compile(r"^(?:\s+(?:written|advance|prior))*(?:\s+notice)?\s+(?:before|prior\s+to|in\s+advance|ahead\s+of|until)\b|^'?\s+(?:advance|prior)\b", re.I)),
             ("after", re.compile(r"^\s+(?:after|from|of|following|since)\b", re.I))]
_PER = re.compile(rf"^\s*(?:(?:per|a|an|each|every|/)\s*(?:calendar\s+)?({_PERIOD})\b|(hourly|daily|weekly|monthly|quarterly|yearly|annually)\b)", re.I)
_PER_NAMES = {"hourly": "hour", "daily": "day", "weekly": "week", "monthly": "month",
              "quarterly": "quarter", "yearly": "year", "annually": "year", "annum": "year"}


def _qualify(fact: Fact, text: str, sentence: Tuple[int, int]) -> None:
    before = text[max(sentence[0], fact.start - 60):fact.start]
    after = text[fact.end:min(sentence[1], fact.end + 60)]
    if fact.kind in ("date", "duration", "time", "money", "percent", "number"):
        hits = [(length, name) for name, length, rx in _BOUND_RX if rx.search(before)]
        if hits:
            fact.bound = max(hits)[1]
            if _NEGATED_LIMIT.search(before):  # "you cannot get more than 104 hours" sets a maximum
                fact.bound = "min" if re.search(r"(?:less|fewer)\s+than", before[-30:], re.I) else "max"
        else:
            fact.bound = next((name for name, rx in _AFTER_BOUND if rx.search(after)), None)
    if fact.kind in ("money", "percent"):
        match = _PER.search(after)
        if match:
            name = (match.group(1) or match.group(2)).lower()
            fact.per = _PER_NAMES.get(name, name)
    if fact.kind == "duration":
        fact.relation = next((name for name, rx in _RELATION if rx.search(after)), None)
        if fact.relation == "before" and fact.bound == "max" and re.search(r"\b(?:no|not)\s+later\s+than\s+(?:\w+\s+){0,2}$", before, re.I):
            fact.bound = "min"  # "no later than 14 days before" means at least 14 days
    nearby = text[max(sentence[0], fact.start - 70):fact.start] + " " + after
    fact.context = frozenset(s for s in content_stems(nearby) if not s[0].isdigit())
    left = re.split(r"[,;:()]|\b(?:and|or|but)\b", text[max(sentence[0], fact.start - 70):fact.start], flags=re.I)[-1]
    right = re.split(r"[,;:()]|\b(?:and|or|but)\b", after, flags=re.I)[0]
    fact.near = frozenset(s for s in content_stems(left + " " + right) if not s[0].isdigit())


def extract(text: str) -> List[Fact]:
    """All checkable facts, in reading order."""
    text = clean(text)
    taken = [False] * len(text)
    spans = sentences(text)
    # List markers are layout, not facts.
    for marker in re.finditer(r"(?m)^\s*(?:\(?\d{1,2}[.)]|[-*•])(?=\s)|(?<![\w)] )(?<![\w)])\(\d{1,2}\)(?=\s+[a-z])", text):
        for i in range(marker.start(), marker.end()):
            taken[i] = True
    facts: List[Fact] = []
    for kind, form, pattern in _PATTERNS:
        for match in pattern.finditer(text):
            start, end = match.span()
            if any(taken[start:end]):
                continue
            value = _normalize(kind, form, match)
            if value is None:
                continue
            if kind == "date" and form == "weekday" and any(
                    f.kind == "date" and 0 <= f.start - end <= 3 for f in facts):
                continue  # "Friday, April 15" is one date
            for i in range(start, end):
                taken[i] = True
            groups = match.groupdict()
            written = _number(match) if any(groups.get(k) for k in ("paren", "digits", "word")) else None
            facts.append(Fact(kind, value, text[start:end], start, end, amount=written))
    facts.sort(key=lambda f: f.start)
    for fact in facts:
        sentence = next((s for s in spans if s[0] <= fact.start < s[1]), (0, len(text)))
        _qualify(fact, text, sentence)
    return facts


def mismatched_numbers(text: str) -> List[Dict]:
    """Places where the words and digits disagree, such as 'thirty (60) days'."""
    out = []
    for match in re.finditer(rf"\b({WORD_NUMBER})\s*\(\s*\$?(\d[\d,]*)\s*\)", clean(text), re.I):
        if parse_number(match.group(1)) != parse_number(match.group(2)):
            out.append({"text": match.group(), "start": match.start(), "end": match.end()})
    return out
