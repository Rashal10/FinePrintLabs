"""What a document costs, what each deadline asks for, and who sent it."""

import re
from typing import Dict, List, Optional

from .facts import clean, extract, sentences

# --- costs -----------------------------------------------------------------------------------

_COST = r"(?:fees?|charges?|rent|deposit|price|premium|penalt(?:y|ies)|fines?|costs?|subscription|membership|instal?lments?|payments?|balance|plan|amount\s+due)"
_NAMED = re.compile(rf"\b((?:(?!{_COST}\b)[A-Za-z][\w'-]*\s+){{0,3}}(?:{_COST}\s+)?{_COST})\b", re.I)
_AFTER = re.compile(rf"^(?:\s*(?:per|a|an|each|every)\s+\w+)?\s+((?:(?!appl|is\b|are\b|if\b|for\b|will\b|must\b|and\b|or\b)[a-z][\w'-]*\s+){{0,2}}{_COST})\b", re.I)
_LEAD = re.compile(r"^(?:(?:the|a|an|any|your|our|this|that|its|full|total|of|to|for|in|and|or|is|are|be|will|must|shall|may|you|we|pay|pays|charge|charged|add|owe|with|plus|by|if|on|not|tenant|landlord|company|customer|member)\s+)+", re.I)
_RARE = re.compile(r"\b(?:late|early|returned|failed|bounced|overdue|cancell?ation|termination|replacement|reinstatement|penalt\w+|fined?|damages?)\b", re.I)
_IF = re.compile(r"\b(?:if|unless|in\s+the\s+event|fail\w*\s+to|failure\s+to|for\s+each\s+(?:late|missed))\b", re.I)
_BACK = re.compile(r"\b(?:refund|reimburse|credit|pay|return)\w*\s+(?:to\s+)?(?:you|the\s+(?:tenant|customer|member|employee))\b|\byou\s+will\s+(?:receive|get)\b", re.I)
_CAP = re.compile(r"\b(?:liab\w+|maximum|cap(?:ped)?|limit(?:ed)?\s+to|exceed|insurance|coverage)\b", re.I)
_EVERY = {"day": "day", "daily": "day", "week": "week", "weekly": "week", "month": "month", "monthly": "month",
          "quarter": "quarter", "quarterly": "quarter", "year": "year", "yearly": "year", "annual": "year", "annually": "year"}
_FIRST = re.compile(r"\b(?:for|during)\s+(?:the|your)?\s*(?:first|initial)\s+(\d+|one|two|three|four|five|six|nine|twelve|eighteen)\s*(?:\(\d+\)\s*)?months?\b", re.I)
_THEN = re.compile(r"^\W*(?:after\s+(?:that|this|the\s+(?:first|initial|promotional))|thereafter|afterwards?|then)\b", re.I)
_COUNT = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "nine": 9, "twelve": 12, "eighteen": 18}


def costs(text: str) -> List[Dict]:
    """Every amount with what it is for. `when` is regular, once, if (only when something happens), back or limit."""
    cleaned, facts, out, first = clean(text), extract(text), [], None
    for start, end in sentences(cleaned):
        sentence = cleaned[start:end]
        phase = _FIRST.search(sentence)
        months = (int(phase[1]) if phase[1].isdigit() else _COUNT[phase[1].lower()]) if phase else None
        after = first if _THEN.search(sentence) else None
        for fact in facts:
            if fact.kind != "money" or not start <= fact.start < end or not fact.amount:
                continue
            before, rest = cleaned[start:fact.start], cleaned[fact.end:end]
            label = _label(before, rest)
            every = _EVERY.get((fact.per or "").lower())
            if not every:
                stated = re.search(r"\b(dai|week|month|quarter|year)ly\b|\bannual\b", label, re.I)
                every = _EVERY.get(stated[0].lower()) if stated else None
            if _BACK.search(sentence):
                when = "back"
            elif _RARE.search(label) or _IF.search(sentence):
                when = "if"
            elif fact.bound and _CAP.search(sentence):
                when = "limit"
            else:
                when = "regular" if every else "once"
            item = {"amount": fact.amount, "text": fact.text, "label": label[:1].upper() + label[1:], "every": every, "when": when,
                    "from": after + 1 if after and when == "regular" else 1, "to": months if when == "regular" else None,
                    "fact": _span(text, fact.start, fact.end), "quote": _span(text, start, end)}
            if not any(all(item[k] == o[k] for k in ("amount", "label", "every", "when")) for o in out):
                out.append(item)
        if months:
            first = months
    return out


def _label(before: str, rest: str) -> str:
    named = [m for m in _NAMED.finditer(before) if len(before) - m.end() <= 45 and "$" not in before[m.end():]]
    close = named and len(before) - named[-1].end() <= 12
    name = named[-1] if close else _AFTER.search(rest) or (named[-1] if named else None)
    if not name:
        return ""
    label = _LEAD.sub("", re.sub(r"\s+", " ", name[1])).strip()
    return re.sub(r"(?<=\w)\s+costs?$", "", label, flags=re.I)


def _span(text: str, start: int, end: int) -> Dict:
    while start < end and text[start].isspace():
        start += 1
    while end > start and text[end - 1].isspace():
        end -= 1
    return {"text": text[start:end], "start": start, "end": end}


# --- what a deadline asks for ----------------------------------------------------------------

_MODAL = r"(?:must|shall|will|may|can|should|needs?\s+to|ha(?:ve|s)\s+to|(?:are|is)\s+required\s+to|agrees?\s+to)"
_ASK = re.compile(rf"(?P<who>(?:\b[\w'-]+\s+){{1,4}}){_MODAL}\s+(?P<act>[^,;:]+)$", re.I)
_ASK_AFTER = re.compile(rf"^[^;:]{{0,90}}?,\s*(?P<who>(?:\b[\w'-]+\s+){{1,4}}){_MODAL}\s+(?P<act>[^,;:.]+)", re.I)
_ORDER = re.compile(r"^\W*(?:please\s+)?(?P<act>(?:pay|send|call|reply|respond|return|submit|file|appeal|contact|apply|complete|sign|register|notify|tell|write|provide|bring|cancel|request|ask)\b[^,;:]*)$", re.I)
_TAIL = re.compile(r"\s+(?:(?:at\s+least|within|by|no\s+(?:later|less|more)\s+than|not\s+(?:later|less|more)\s+than|on\s+or\s+before|before|up\s+to|until|prior\s+to|and|or|a|an|the|of|on|in|with|for|not)\s*)+$", re.I)
_YOU = re.compile(r"\b(?:you|tenants?|lessees?|renters?|residents?|customers?|members?|borrowers?|employees?|subscribers?|applicants?|buyers?|participants?)\b", re.I)
_THEM = re.compile(r"\b(?:we|us|landlord|lessor|company|owner|provider|lender|employer|seller|bank|agency|club|school)\b", re.I)
_LEAVE = re.compile(r"\b(?:renew\w*|cancel\w*|terminat\w*|non-?renew\w*|mov(?:e|ing)\s+out|vacat\w*)\b", re.I)
_DISPUTE = re.compile(r"\b(?:appeal|dispute|contest|object|hearing|opt\s+out)\w*\b", re.I)
_PAY = re.compile(r"\b(?:pay|payment|paid|owe|amount\s+due)\b", re.I)


def describe(sentence: str, at: int) -> Dict:
    """What a deadline at this position in the sentence asks for: {action, who, topic}. The words are the document's own."""
    sentence = clean(sentence)
    before, after = sentence[:at], sentence[at:]
    found = _ASK.search(before) or _ORDER.search(before) or _ASK_AFTER.search(after)
    action, who = None, None
    if found:
        subject = (found.groupdict().get("who") or "you").strip()
        who = "you" if _YOU.search(subject) else "them" if _THEM.search(subject) else None
        action = found["act"].strip()
        previous = None
        while action != previous:
            previous, action = action, _TAIL.sub("", " " + action).strip()
        if action.lower().startswith("be "):
            subject = re.sub(r"^(?:.*\s)?(?=(?:the|your|a|an|all|any)\s)", "", subject, flags=re.I)
            action = f"{subject} must {action}"
        if action.lower().startswith("not ") or not 3 <= len(action) <= 70 or not re.search(r"[a-z]{3}", action, re.I):
            action = None
        purpose = re.match(r"\W*(to\s+(?!the\b|whom\b|do\s+(?:so|this|that|it)\b)[^,.;:]{3,40}),", sentence, re.I)
        if action and purpose and len(action) + len(purpose[1]) < 75:
            action += " " + purpose[1][0].lower() + purpose[1][1:]
    topic = "arbitration" if re.search(r"\barbitrat", sentence, re.I) else "leave" if _LEAVE.search(sentence) else "dispute" if _DISPUTE.search(sentence) else "pay" if _PAY.search(sentence) else None
    return {"action": action[:1].upper() + action[1:] if action else None, "who": who, "topic": topic}


def sender(text: str) -> Optional[str]:
    """The name at the top of a letter, when the first line looks like one."""
    line = next((l.strip() for l in clean(text).split("\n") if l.strip()), "")
    if not 3 <= len(line) <= 60 or line[-1] in ".,:;?!" or re.search(r"\d{3}|^(?:dear|re|to|from|date|notice|page)\b", line, re.I):
        return None
    if not re.fullmatch(r"(?:[A-Z][\w&'.-]*|of|the|and|for|&)(?:\s+(?:[A-Z][\w&'.-]*|of|the|and|for|&))*", line):
        return None
    if re.search(r"\b(?:agreement|contract|lease|terms|notice|letter|policy|conditions|plan)\b", line, re.I):
        return None
    return line.title() if line.isupper() else line
