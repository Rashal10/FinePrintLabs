"""Read one document: what to do and by when, what to watch out for, and what changed between versions."""

import calendar
import re
from collections import Counter
from datetime import date, datetime, timedelta, timezone
from difflib import SequenceMatcher
from typing import Dict, List, Optional

from .clauses import read_clauses
from .compare import check
from .facts import clean, extract, mismatched_numbers, sentences


def _span(text: str, start: int, end: int) -> Dict:
    while start < end and text[start].isspace():
        start += 1
    while end > start and text[end - 1].isspace():
        end -= 1
    return {"text": text[start:end], "start": start, "end": end}


# --- what do I have to do? -------------------------------------------------------------------

_CONSEQUENCE = re.compile(
    r"\b(?:failure\s+to|fail(?:s|ed)?\s+to|if\s+(?:you|the\s+\w+|\w+)\s+(?:do|does|did|has|have)\s*(?:n't|\s+not)|or\s+else|otherwise|"
    r"late\s+(?:fee|charge|payment)|penalt(?:y|ies)|fined?|forfeit\w*|evict\w*|terminat\w+|disconnect\w*|lose\s+(?:your|the)|will\s+be\s+(?:charged|denied|closed|cancell?ed|suspended))\b", re.I)
_RULE_RELATIVE = re.compile(r"\s*,?\s*(?P<link>after|of|from|following|before|prior\s+to|in\s+advance\s+of|since)\s+(?P<event>[^,.;:()]{3,80})", re.I)


def deadlines(text: str) -> List[Dict]:
    """Dates and countdowns that limit when something must happen."""
    cleaned, spans, out = clean(text), sentences(clean(text)), []
    for fact in extract(text):
        sentence = next((s for s in spans if s[0] <= fact.start < s[1]), None)
        if sentence is None:
            continue
        item = {"quote": _span(text, *sentence), "fact": _span(text, fact.start, fact.end), "bound": fact.bound}
        if fact.kind == "date" and fact.bound == "max" and fact.value[0] == "ymd" and fact.value[2] and fact.value[3]:
            _, year, month, day = fact.value
            out.append({**item, "type": "date", "year": year, "month": month, "day": day})
        elif fact.kind == "duration" and (fact.bound == "max" or fact.relation == "before"):
            after = _RULE_RELATIVE.match(cleaned, fact.end, sentence[1])
            if not after and fact.bound != "max":
                continue
            before = bool(after) and after["link"].lower().split()[0] in ("before", "prior", "in")
            if not after and re.search(r"\b(?:up\s+to|maximum|exceed|more\s+than|longer\s+than|less\s+than)\b[^,.;]{0,15}$", cleaned[sentence[0]:fact.start], re.I):
                continue  # "up to 30 days" is a length, not a deadline
            unit, count = _written_unit(fact)
            event = re.split(r"\s+(?:and|or|unless|if|will|must|shall)\b", after["event"].strip())[0] if after else None
            out.append({**item, "type": "countdown", "count": count, "unit": unit,
                        "direction": "before" if before else "after", "event": event})
    return out


def _written_unit(fact) -> tuple:
    """Use the unit in the text, so '2 weeks' stays 2 weeks."""
    unit = re.search(r"(hour|day|week|month|year)", fact.text, re.I).group().lower()
    if fact.value[0].startswith("business"):
        unit = "business " + unit
    return unit, int(fact.amount) if fact.amount == int(fact.amount) else fact.amount


def due_date(event: date, count: float, unit: str, direction: str = "after") -> Optional[date]:
    """Count from the event. The event's own day is day zero. Holidays are not taken into account."""
    sign = -1 if direction == "before" else 1
    if unit in ("month", "year"):
        months = int(count * (12 if unit == "year" else 1)) * sign
        index = event.year * 12 + event.month - 1 + months
        year, month = divmod(index, 12)
        if not 1 <= year <= 9999:
            return None
        return date(year, month + 1, min(event.day, calendar.monthrange(year, month + 1)[1]))
    if unit == "business day":
        day, left = event, int(count)
        while left > 0:
            day += timedelta(days=sign)
            left -= day.weekday() < 5
        return day
    days = {"day": 1, "week": 7}.get(unit)
    if days is None:
        return None  # hours need a clock, not a calendar
    try:
        return event + timedelta(days=int(count * days) * sign)
    except OverflowError:
        return None


def _escape(value: str) -> str:
    return re.sub(r"\s+", " ", value).replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").strip()


def _fold(line: str) -> str:
    """Calendar files allow 75 bytes a line; longer ones continue after a space."""
    out, current = [], ""
    for char in line:
        if len((current + char).encode("utf-8")) > (75 if not out else 74):
            out.append(current)
            current = ""
        current += char
    return "\r\n ".join(out + [current])


def calendar_file(events: List[Dict], now: Optional[datetime] = None) -> str:
    """An .ics file with one all-day entry per event ({"date": "2026-01-31", "title", "notes"})."""
    stamp = (now or datetime.now(timezone.utc)).strftime("%Y%m%dT%H%M%SZ")
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//FactLocker//Deadlines//EN"]
    for i, event in enumerate(events):
        day = date.fromisoformat(event["date"])
        lines += ["BEGIN:VEVENT", f"UID:{stamp}-{i}@factlocker", f"DTSTAMP:{stamp}",
                  f"DTSTART;VALUE=DATE:{day:%Y%m%d}", f"DTEND;VALUE=DATE:{day + timedelta(days=1):%Y%m%d}",
                  f"SUMMARY:{_escape(event['title'])}", f"DESCRIPTION:{_escape(event.get('notes', ''))}",
                  "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-P2D", f"DESCRIPTION:{_escape(event['title'])}", "END:VALARM",
                  "END:VEVENT"]
    return "\r\n".join(_fold(line) for line in lines + ["END:VCALENDAR"]) + "\r\n"


def action_card(text: str) -> Dict:
    """Quote the sentences that ask for something. We quote rather than reword, so nothing can be lost."""
    cleaned = clean(text)
    spans = sentences(cleaned)
    groups: Dict[str, List[Dict]] = {"must": [], "must_not": [], "may": [], "consequences": []}
    facts = extract(text)
    clauses = read_clauses(text)
    for start, end in spans:
        forces = {c.force for c in clauses if c.sentence == (start, end)}
        quote = _span(text, start, end)
        if not quote["text"]:
            continue
        inside = [{"kind": f.kind, **_span(text, f.start, f.end)} for f in facts
                  if start <= f.start < end and f.kind in ("date", "duration", "time", "money", "percent", "contact")]
        item = {"quote": quote, "facts": inside}
        if _CONSEQUENCE.search(cleaned, start, end):
            groups["consequences"].append(item)
        if "forbid" in forces:
            groups["must_not"].append(item)
        if "must" in forces:
            groups["must"].append(item)
        elif "may" in forces and "forbid" not in forces:
            groups["may"].append(item)
    return {**groups, "deadlines": deadlines(text)}


# --- what should I watch out for? ------------------------------------------------------------

_TRAPS = [
    ("Renews by itself", "You may keep paying unless you cancel in time.",
     r"\b(?:auto(?:matically|matic|-)?\s*renew\w*|renews?\s+automatically|automatic\s+(?:renewal|extension)|deemed\s+renewed|(?:shall|will)\s+(?:be\s+)?(?:renew(?:ed)?|extend(?:ed)?)\s+(?:for|automatically)|"
     r"automatically\s+(?:be\s+)?(?:re-?new|extend|prolong|continue|roll)\w*|(?:renew|extend|prolong|continu)\w*\s+automatically|"
     r"(?:continue|remain\s+in|effective)\b[^.;]{0,140}\b(?:thereafter|indefinitely|month[\s-]+to[\s-]+month|year[\s-]+to[\s-]+year)\b[^.;]{0,60}\buntil\b[^.;]{0,30}\b(?:terminat|cancel)\w*|"
     r"month[\s-]+to[\s-]+month\b[^.;]{0,40}\buntil\b)"),
    ("Cancelling has a deadline", "Miss this window and you may be locked in.",
     r"\b(?:cancel\w*|terminat\w*|non-?renew\w*)\b[^.;]{0,120}\b(?:at\s+least|no\s+later\s+than|not\s+less\s+than|within|prior\s+to|in\s+advance)\b|\b(?:at\s+least|not\s+less\s+than)\b[^.;]{0,60}\bnotice\b[^.;]{0,60}\b(?:cancel\w*|terminat\w*|vacat\w*|renew\w*)"),
    ("It can be ended early", "Check who can end it, and how much warning they must give.",
     r"\b(?:may|can|right\s+to|entitled\s+to|option\s+to)\s+(?:also\s+|elect\s+to\s+|immediately\s+)?(?:terminate|cancel|end)\b[^.;]{0,140}?\b(?:at\s+any\s+time|for\s+any\s+(?:or\s+no\s+)?reason|without\s+(?:any\s+)?(?:cause|reason)|for\s+convenience|(?:up)?on\b[^.;]{0,50}\bnotice|by\s+(?:giving|providing)\b[^.;]{0,70}\bnotice)"),
    ("Money you will not get back", "This payment is not refundable, or can be kept.",
     r"\b(?:non-?refundable|not\s+(?:be\s+)?refund(?:able|ed)|no\s+refunds?|forfeit\w*)"),
    ("Fee or penalty", "Check when this is charged and how much it is.",
     r"\b(?:late|early\s+termination|cancell?ation|processing|administrative|convenience|service|returned\s+(?:check|payment))\s+(?:fee|charge|penalty)\w*|\bliquidated\s+damages\b|\bpenalty\s+(?:of|equal)"),
    ("They can change the terms", "The other side can change this without asking you.",
     r"\b(?:sole\s+(?:and\s+absolute\s+)?discretion|(?:change|modify|amend|revise|increase)\w*\b[^.;]{0,80}\b(?:at\s+any\s+time|without\s+(?:prior\s+)?notice)|(?:at\s+any\s+time|without\s+(?:prior\s+)?notice)[^.;]{0,60}\b(?:change|modify|amend|revise|increase))"),
    ("Limits on going to court", "You may be giving up the right to sue or join a group claim.",
     r"\b(?:(?:binding|mandatory)\s+arbitration|arbitrat(?:ion|ed)|class\s+action|jury\s+trial)"),
    ("You give up a right", "Make sure you know which right this is.",
     r"\bwaive[sd]?\b|\bwaiver\s+of\b|\brelinquish\w*|\brelease\w*\s+(?:and\s+discharge|\w+\s+from\s+(?:any|all))"),
    ("They limit what they owe you", "If something goes wrong, you may recover little or nothing.",
     r"\b(?:not\s+(?:be\s+)?(?:held\s+)?(?:liable|responsible)|no\s+liability|(?:in\s+no\s+event|under\s+no\s+circumstances|neither)\b[^.;]{0,160}\b(?:liable|liability|responsible)|"
     r"liability\b[^.;]{0,160}\b(?:limited\s+to|(?:not|never)\s+exceed|exceed)|disclaim\w*\b[^.;]{0,60}\bliabilit\w+|(?:limited|capped)\b[^.;]{0,30}\bdirect\s+damages|as[\s-]is\b)"),
    ("You may have to cover their losses", "You could be asked to pay their costs or claims against them.",
     r"\b(?:indemnif\w+|hold\s+(?:\w+\s+){0,4}harmless)"),
    ("Payments taken by themselves", "Money can be taken from your account without asking each time.",
     r"\b(?:automatic\s+(?:payment|debit|withdrawal)|automatically\s+(?:charged?|debit\w*|deduct\w*)|auto-?pay|preauthorized)"),
    ("Your information may be shared", "Check who gets it and whether you can say no.",
     r"\b(?:share|sell|disclose|transfer)\w*\b[^.;]{0,60}\b(?:personal|your)\s+(?:information|data)\b|\bthird[\s-]part(?:y|ies)\b[^.;]{0,60}\b(?:information|data)\b"),
]
_TRAPS = [(title, why, re.compile(rx, re.I)) for title, why, rx in _TRAPS]


def traps(text: str) -> List[Dict]:
    """Wording that often costs people money or rights. A pattern list: it can miss things."""
    cleaned, out = clean(text), []
    for start, end in sentences(cleaned):
        for title, why, pattern in _TRAPS:
            hit = pattern.search(cleaned, start, end)
            if hit:
                out.append({"title": title, "why": why, "quote": _span(text, start, end), "hit": _span(text, hit.start(), hit.end())})
    for clash in mismatched_numbers(text):
        out.append({"title": "The number and the word disagree", "why": "Ask in writing which one is right.",
                    "quote": _span(text, clash["start"], clash["end"]), "hit": _span(text, clash["start"], clash["end"])})
    return sorted(out, key=lambda t: t["hit"]["start"])


# --- what changed? ---------------------------------------------------------------------------

_SAME_SENTENCE = 0.55


def _flat(value: str) -> str:
    return re.sub(r"\W+", " ", clean(value)).lower().strip()


def _matters(text: str) -> bool:
    return bool(extract(text)) or any(c.force in ("must", "forbid", "free", "may", "not", "will") for c in read_clauses(text))


def compare_versions(old: str, new: str) -> List[Dict]:
    """Sentence-by-sentence differences, with the facts that changed in each."""
    a = [_span(old, *s) for s in sentences(clean(old))]
    b = [_span(new, *s) for s in sentences(clean(new))]
    left, right = [], []
    for tag, i1, i2, j1, j2 in SequenceMatcher(None, [_exact(x["text"]) for x in a], [_exact(x["text"]) for x in b], autojunk=False).get_opcodes():
        if tag != "equal":
            left += a[i1:i2]
            right += b[j1:j2]
    words = [[_flat(x["text"]).split() for x in side] for side in (left, right)]
    bags = [[Counter(w) for w in side] for side in words]
    pairs = []
    for i, x in enumerate(words[0]):
        for j, y in enumerate(words[1]):
            # Shared words cap the score, and counting them is much cheaper than aligning them.
            if x and y and 2 * sum((bags[0][i] & bags[1][j]).values()) / (len(x) + len(y)) >= _SAME_SENTENCE:
                pairs.append((SequenceMatcher(None, x, y, autojunk=False).ratio(), i, j))
    pairs.sort(key=lambda p: (-p[0], abs(p[1] - p[2])))
    partner, used = {}, set()
    for score, i, j in pairs:
        if score < _SAME_SENTENCE:
            break
        if i not in partner and j not in used:
            partner[i] = j
            used.add(j)
    out = []
    for i, x in enumerate(left):
        if i not in partner:
            out.append({"type": "removed", "old": x, "new": None, "details": [], "matters": _matters(x["text"])})
            continue
        y = right[partner[i]]
        if _exact(x["text"]) == _exact(y["text"]):
            continue  # only moved
        report = check(x["text"], y["text"])
        details = [f.message.replace("The original", "The old version").replace("the original", "the old version")
                   .replace("The rewrite", "The new version").replace("the rewrite", "the new version")
                   for f in report.findings if f.status in ("changed", "added", "missing")]
        out.append({"type": "changed", "old": x, "new": y, "details": details, "matters": bool(details)})
    out += [{"type": "added", "old": None, "new": y, "details": [], "matters": _matters(y["text"])}
            for j, y in enumerate(right) if j not in used]
    return sorted(out, key=lambda c: (not c["matters"], (c["new"] or c["old"])["start"]))


def _exact(value: str) -> str:
    """Ignore spacing and quote style, but not punctuation inside numbers."""
    return re.sub(r"\s+", " ", clean(value)).strip().rstrip(".;:").lower()
