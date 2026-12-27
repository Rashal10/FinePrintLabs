"""Compare an original with a rewrite and say what was kept, changed, dropped or invented."""

import re
from dataclasses import asdict, dataclass
from typing import Dict, List, Optional

from .clauses import Clause, read_clauses, read_conditions, similarity
from .facts import Fact, clean, extract
from .words import role_in

KEPT, CHANGED, MISSING, ADDED, UNVERIFIED = "kept", "changed", "missing", "added", "unverified"
ALARMS = (CHANGED, MISSING, ADDED)

MATCH = 0.5    # enough shared words to call two clauses the same statement
STRONG = 0.62  # enough to accuse the rewrite of changing it


# These checks failed our own accuracy bar on unseen text, so they are shown as "check this", not as errors.
EXPERIMENTAL = ("obligation", "party", "condition")


@dataclass
class Finding:
    status: str
    kind: str
    message: str
    severity: str = "high"
    source: Optional[Dict] = None   # {"text", "start", "end"} in the original
    rewrite: Optional[Dict] = None  # the same, in the rewrite

    @property
    def experimental(self) -> bool:
        return self.kind in EXPERIMENTAL


@dataclass
class Report:
    findings: List[Finding]

    @property
    def counts(self) -> Dict[str, int]:
        return {s: sum(f.status == s for f in self.findings)
                for s in (KEPT, CHANGED, MISSING, ADDED, UNVERIFIED)}

    @property
    def alarms(self) -> List[Finding]:
        """Everything worth the reader's attention, including experimental checks."""
        return [f for f in self.findings if f.status in ALARMS and f.severity == "high"]

    @property
    def problems(self) -> List[Finding]:
        """Alarms about amounts, dates and other values: the checks that passed our tests."""
        return [f for f in self.alarms if not f.experimental]

    @property
    def verdict(self) -> str:
        """problems, warnings, review, clear, or empty. Never a promise that the rewrite is correct."""
        if not self.findings:
            return "empty"
        if self.problems:
            return "problems"
        if self.alarms:
            return "warnings"
        return "clear" if all(f.status == KEPT for f in self.findings) else "review"

    def to_dict(self) -> Dict:
        return {"verdict": self.verdict, "counts": self.counts,
                "findings": [{**asdict(f), "experimental": f.experimental, "alarm": f in self.alarms}
                             for f in self.findings]}


def _span(text: str, start: int, end: int) -> Dict:
    while start < end and text[start] in " \n,;-(":
        start += 1
    while end > start and text[end - 1] in " \n,;-(":
        end -= 1
    return {"text": text[start:end], "start": start, "end": end}


# --- dates, amounts and other values ---------------------------------------------------------

_NAMES = {"date": "date", "duration": "time period", "time": "time", "money": "amount", "percent": "percentage",
          "reference": "reference", "contact": "contact detail", "number": "number"}
_VALUE_KINDS_HIGH = ("date", "duration", "time", "money", "percent", "contact")


def _same_value(a: Fact, b: Fact) -> Optional[str]:
    """'same', 'vague' when the rewrite is less precise, or None."""
    if a.kind != b.kind:
        if _same_age(a, b) or _same_age(b, a):
            return "same"
        # "thirty (30) instead of fifty (50) days" leaves out the first unit.
        bare = b.kind == "number" and b.value[0] == "n" and a.kind in ("duration", "percent", "money")
        return "vague" if bare and a.amount == b.value[1] else None
    if a.kind == "date" and a.value[0] == b.value[0] == "ymd":
        pairs = list(zip(a.value[1:], b.value[1:]))
        if any(x is not None and y is not None and x != y for x, y in pairs):
            return None
        if not any(x is not None and x == y for x, y in pairs):
            return None
        return "vague" if any(x is not None and y is None for x, y in pairs[1:]) else "same"
    if a.kind == "reference" and a.value[-1] == b.value[-1]:
        return "same"
    return "same" if a.value == b.value else None


def _same_age(number: Fact, period: Fact) -> bool:
    """'18 or older' means '18 years old or older'."""
    return (number.kind == "number" and period.kind == "duration" and number.value[0] == "n"
            and period.value == ("month", number.value[1] * 12) and "age" in number.context | period.context)


def _conflict(a: Fact, b: Fact) -> Optional[str]:
    if a.bound and b.bound and a.bound != b.bound:
        return "a minimum became a maximum" if a.bound == "min" else "a maximum became a minimum"
    if a.per and b.per and a.per != b.per:
        return f"per {a.per} became per {b.per}"
    if a.relation and b.relation and a.relation != b.relation:
        return f'"{a.relation}" became "{b.relation}"'
    return None


def _closeness(a: Fact, b: Fact) -> int:
    return len(a.context & b.context)


def _swapped(source: List[Fact], rewrite: List[Fact]) -> List[tuple]:
    """Two values that each survived, but traded places."""
    out = []
    once = lambda facts, f: sum(_same_value(f, g) == "same" for g in facts) == 1
    for i, a in enumerate(source):
        for b in source[i + 1:]:
            if a.kind != b.kind or a.kind in ("reference", "contact") or a.value == b.value:
                continue
            if not (once(source, a) and once(source, b)):
                continue
            ra = [f for f in rewrite if _same_value(a, f)]
            rb = [f for f in rewrite if _same_value(b, f)]
            if len(ra) != 1 or len(rb) != 1:
                continue
            only_a, only_b = a.near - b.near, b.near - a.near
            straight = len(only_a & ra[0].near) + len(only_b & rb[0].near)
            crossed = len(only_a & rb[0].near) + len(only_b & ra[0].near)
            if crossed >= 2 and crossed >= straight + 2:
                out.append((a, ra[0], b, rb[0]))
    return out


def _compare_values(source_text: str, rewrite_text: str) -> List[Finding]:
    source, rewrite = extract(source_text), extract(rewrite_text)
    findings: List[Finding] = []
    used = set()
    unmatched: List[Fact] = []
    src = lambda f: _span(source_text, f.start, f.end)
    new = lambda f: _span(rewrite_text, f.start, f.end)

    swaps = {}
    for a, ra, b, rb in _swapped(source, rewrite):
        swaps[id(a)], swaps[id(b)] = (ra, b), (rb, a)

    seen = set()
    for fact in source:
        name = _NAMES[fact.kind]
        severity = "high" if fact.kind in _VALUE_KINDS_HIGH else "low"
        matches = [r for r in rewrite if _same_value(fact, r)]
        used.update(id(r) for r in matches)
        key = (fact.kind, fact.value, fact.bound, fact.per, fact.relation)
        if key in seen and (matches or any(u.value == fact.value and u.kind == fact.kind for u in unmatched)):
            continue
        seen.add(key)
        if id(fact) in swaps:
            match, other = swaps[id(fact)]
            findings.append(Finding(CHANGED, fact.kind, f'"{fact.text}" and "{other.text}" seem to have swapped places.',
                                    source=src(fact), rewrite=new(match)))
            continue
        if not matches:
            unmatched.append(fact)
            continue
        matches.sort(key=lambda r: (_conflict(fact, r) is not None, _same_value(fact, r) == "vague", -_closeness(fact, r)))
        best = matches[0]
        conflict = _conflict(fact, best)
        # The same value can appear twice with different meanings, so trust the closest wording.
        same_meaning = [f for f in source if _same_value(f, best) == "same" and not _conflict(f, best)]
        if conflict and not same_meaning:
            findings.append(Finding(CHANGED, fact.kind, f"The {name} is the same, but {conflict}.",
                                    source=src(fact), rewrite=new(best)))
        elif conflict:
            findings.append(Finding(UNVERIFIED, fact.kind, f"This {name} appears, but in a different sense.",
                                    source=src(fact), rewrite=new(best)))
        elif _same_value(fact, best) == "vague":
            findings.append(Finding(UNVERIFIED, fact.kind, f"The rewrite gives a less exact {name}.",
                                    source=src(fact), rewrite=new(best)))
        else:
            findings.append(Finding(KEPT, fact.kind, f"The {name} matches.", severity, src(fact), new(best)))

    extras = [r for r in rewrite if id(r) not in used]
    # Pair what vanished with what appeared: "$25" gone and "$2,500" new is one change.
    pairs = sorted(((_closeness(a, r), a, r) for a in unmatched for r in extras if a.kind == r.kind),
                   key=lambda p: -p[0])
    paired = set()
    for closeness, a, r in pairs:
        if id(a) in paired or id(r) in paired:
            continue
        alone = sum(u.kind == a.kind for u in unmatched) == 1 and sum(e.kind == a.kind for e in extras) == 1
        if closeness == 0 and not alone:
            continue
        paired.update((id(a), id(r)))
        severity = "high" if a.kind in _VALUE_KINDS_HIGH else "low"
        if a.kind == "number" and a.value[0] == "n":
            severity = "high" if closeness else "low"
        findings.append(Finding(CHANGED, a.kind, f'"{a.text}" became "{r.text}".', severity, src(a), new(r)))
    for fact in unmatched:
        if id(fact) not in paired:
            severity = "high" if fact.kind in _VALUE_KINDS_HIGH else "low"
            findings.append(Finding(MISSING, fact.kind, f'"{fact.text}" is not in the rewrite.', severity, src(fact)))
    for fact in extras:
        if id(fact) not in paired:
            small = fact.kind == "number" and fact.value[0] == "n" and fact.value[1] <= 12
            findings.append(Finding(UNVERIFIED if small else ADDED, fact.kind, f'"{fact.text}" is not in the original.',
                                    "low" if small or fact.kind == "reference" else "high", rewrite=new(fact)))
    return findings


# --- obligations and negation ----------------------------------------------------------------

_SAYS = {"must": "is required", "forbid": "is not allowed", "free": "is not required", "may": "is allowed or possible",
         "should": "is only recommended", "will": "will happen", "not": "is negated", "plain": "is stated as fact"}

# For each force in the original: which forces keep it, and which contradict it.
_KEEPS = {
    "must": {"must", "plain", "will"},
    "forbid": {"forbid", "not"},
    "free": {"free", "may", "not"},
    "may": {"may", "plain", "will"},
    "should": {"should", "plain", "must"},
    "not": {"not", "forbid", "free"},
}
_BREAKS = {
    "must": {"may", "should", "free", "forbid", "not"},
    "forbid": {"must", "may", "will", "plain", "should", "free"},
    "free": {"must"},
    "may": {"must", "forbid"},
    "should": {"forbid", "free"},
    "not": {"plain", "must", "may", "will"},
}


def _score(a: Clause, b: Clause) -> float:
    score = similarity(a.stems, b.stems, a.head)
    if a.head == b.head or a.head in b.stems:
        score += 0.1
    return score


def _excused(clause: Clause, match: Clause) -> bool:
    """'May be used only for X' says the same as 'must be used for X' or 'must not be used for Y'."""
    if match.only:
        return clause.negated or match.force == "may"
    if clause.only:
        return match.negated
    return match.limited and not clause.limited and clause.negated and match.exempts


def _explained_elsewhere(match: Clause, clause: Clause, source: List[Clause]) -> bool:
    """True when the rewrite's statement agrees with a different part of the original at least as well."""
    mine, shared = _score(match, clause), len(match.stems & clause.stems)
    if clause.head in match.stems:
        source = [other for other in source if clause.head in other.stems]
    return any(other is not clause and _score(match, other) >= mine and len(match.stems & other.stems) >= shared
               and (other.force == match.force or (clause.negated and not other.negated and other.force != "plain"))
               for other in source)


def _compare_clauses(source_text: str, rewrite_text: str) -> List[Finding]:
    source, rewrite = read_clauses(source_text), read_clauses(rewrite_text)
    source_roles = {r for r in map(role_in, re.findall(r"[A-Za-z]+", source_text)) if r}
    findings: List[Finding] = []
    explained = set()
    named: Dict[str, Dict[str, list]] = {}  # which source party "you" and "we" stand for
    for clause in source:
        if clause.force not in _KEEPS:
            continue
        where = _span(source_text, clause.start, clause.end)
        ranked = sorted(((_score(clause, r), i, r) for i, r in enumerate(rewrite)), key=lambda t: (-t[0], t[1]))
        ranked = [t for t in ranked if t[0] >= MATCH]
        if not ranked:
            findings.append(Finding(UNVERIFIED, "obligation", "We could not find this statement in the rewrite.", source=where))
            continue
        top = ranked[0][0]
        near = [r for score, _, r in ranked if score >= top * 0.85]
        agreeing = [r for r in near if r.force in _KEEPS[clause.force]
                    or (clause.negated and r.denies)]
        # A stray phrase must not excuse a contradiction in the clause that matches far better.
        against = max((len(r.stems & clause.stems) for r in near if r.force in _BREAKS[clause.force] and r not in agreeing), default=0)
        agreeing = [r for r in agreeing if len(r.stems & clause.stems) >= (against if r.force == "plain" else against / 2)]
        match = agreeing[0] if agreeing else max(near, key=lambda r: len(r.stems & clause.stems))
        explained.add(id(match))
        there = _span(rewrite_text, match.start, match.end)
        if agreeing:
            swapped = (clause.role and match.role and clause.role != match.role
                       and (match.role in source_roles or {clause.role, match.role} == {"you", "we"})
                       and top >= STRONG)
            reversed_ = (clause.role is None and clause.recipient and clause.head == match.head
                         and match.role == clause.recipient and match.recipient and match.recipient != match.role)
            if clause.role and match.role in ("you", "we") and match.role not in source_roles:
                named.setdefault(clause.role, {}).setdefault(match.role, []).append((where, there))
            if reversed_:
                findings.append(Finding(CHANGED, "party", f"In the original this is done for the {clause.recipient}; "
                                        "in the rewrite they have to do it.", source=where, rewrite=there))
            elif swapped and not any(r.role == clause.role for r in agreeing):
                findings.append(Finding(CHANGED, "party", f"In the original this is about the {clause.role}; "
                                        f"in the rewrite it is about the {match.role}.", source=where, rewrite=there))
            else:
                findings.append(Finding(KEPT, "obligation", f"Both say this {_SAYS[clause.force]}.", source=where, rewrite=there))
        elif (match.force in _BREAKS[clause.force] and top >= STRONG and not _excused(clause, match)
              and not _explained_elsewhere(match, clause, source)
              and (clause.force != "not" or clause.head in match.stems or len(clause.stems & match.stems) >= 4)):
            findings.append(Finding(CHANGED, "obligation", f"The original says this {_SAYS[clause.force]}; "
                                    f"the rewrite says it {_SAYS[match.force]}.", source=where, rewrite=there))
        else:
            findings.append(Finding(UNVERIFIED, "obligation", "Mentioned in the rewrite, but worded too differently to confirm.",
                                    source=where, rewrite=there))

    for role, uses in named.items():
        if len(uses) == 2:  # the same party is "you" in one place and "we" in another
            fewer = min(uses, key=lambda k: len(uses[k]))
            tie = len(uses["you"]) == len(uses["we"])
            for where, there in uses[fewer]:
                findings.append(Finding(UNVERIFIED if tie else CHANGED, "party",
                                        f'The {role} is called both "you" and "we" in the rewrite.', source=where, rewrite=there))

    findings += _read_backwards(source, rewrite, source_text, rewrite_text, findings)

    # The other direction: a "not" or a duty that the original never had.
    for clause in rewrite:
        if id(clause) in explained or not clause.negated:
            continue
        ranked = sorted(((_score(clause, s), i, s) for i, s in enumerate(source)), key=lambda t: (-t[0], t[1]))
        here = _span(rewrite_text, clause.start, clause.end)
        if not ranked or ranked[0][0] < MATCH:
            findings.append(Finding(UNVERIFIED, "obligation", "We could not find this statement in the original.", rewrite=here))
            continue
        top, _, _ = ranked[0]
        near = [s for score, _, s in ranked if score >= top * 0.85]
        best = near[0]
        if clause.negated and top >= STRONG and not clause.limited and not any(s.denies or s.negated or s.limited for s in near):
            findings.append(Finding(CHANGED, "obligation", 'The rewrite adds a "not" that is absent from the original.',
                                    source=_span(source_text, best.start, best.end), rewrite=here))
    return findings + _leftovers(source, rewrite, source_text, rewrite_text, findings)


def _agree(theirs: Clause, ours: Clause) -> bool:
    return (ours.force == theirs.force or ours.force in _KEEPS.get(theirs.force, ()) or theirs.force in _KEEPS.get(ours.force, ())
            or (theirs.denies and ours.negated) or (theirs.negated and ours.denies))


def _read_backwards(source: List[Clause], rewrite: List[Clause], source_text: str, rewrite_text: str,
                    found: List[Finding]) -> List[Finding]:
    """Start from each strong statement in the rewrite and ask which part of the original it came from.

    One long original sentence often becomes two short ones, and only the closest gets checked the other way.
    """
    out = []
    flagged = {f.rewrite["start"] for f in found if f.status == CHANGED and f.rewrite}
    for ours in rewrite:
        if ours.force == "plain" or len(ours.stems) < 2 or ours.only:
            continue
        here = _span(rewrite_text, ours.start, ours.end)
        ranked = sorted(((len(ours.stems & s.stems), _score(s, ours), i, s) for i, s in enumerate(source)), key=lambda t: (-t[0], t[3].force == "plain", -t[1], t[2]))
        if not ranked or here["start"] in flagged:
            continue
        shared, score, _, best = ranked[0]
        if shared < 3 and not ours.stems <= best.stems or score < MATCH or similarity(ours.stems, best.stems, ours.head) < MATCH:
            continue
        near = [s for n, _, _, s in ranked if n >= (shared if s.force == "plain" and best.force != "plain" else shared * 0.7)]
        if any(_agree(s, ours) or s.only or s.limited and ours.negated for s in near):
            continue
        if ours.force in _BREAKS.get(best.force, ()) and not _excused(best, ours):
            out.append(Finding(CHANGED, "obligation", f"The original says this {_SAYS[best.force]}; "
                               f"the rewrite says it {_SAYS[ours.force]}.",
                               source=_span(source_text, best.start, best.end), rewrite=here))
    return out


def _leftovers(source: List[Clause], rewrite: List[Clause], source_text: str, rewrite_text: str,
               found: List[Finding]) -> List[Finding]:
    """Every rule in the rewrite gets an answer. If nothing above spoke about it, say so instead of staying silent."""
    covered = {f.rewrite["start"] for f in found if f.rewrite}
    out = []
    for ours in rewrite:
        here = _span(rewrite_text, ours.start, ours.end)
        if ours.force == "plain" or here["start"] in covered:
            continue
        ranked = sorted(((len(ours.stems & s.stems), _score(s, ours), -i) for i, s in enumerate(source)), reverse=True)
        best = source[-ranked[0][2]] if ranked else None
        if best is not None and ranked[0][1] >= STRONG and best.force == ours.force:
            out.append(Finding(KEPT, "obligation", f"Both say this {_SAYS[ours.force]}.",
                               source=_span(source_text, best.start, best.end), rewrite=here))
        else:
            out.append(Finding(UNVERIFIED, "obligation", "We could not confirm this rule from the original.", rewrite=here))
    return out


def _compare_conditions(source_text: str, rewrite_text: str) -> List[Finding]:
    source, rewrite = read_conditions(source_text), read_conditions(rewrite_text)
    clauses = read_clauses(rewrite_text)
    findings, used = [], set()
    for cond in source:
        where = _span(source_text, cond.start, cond.end)
        ranked = sorted(((similarity(cond.stems, r.stems), i) for i, r in enumerate(rewrite)), reverse=True)
        if ranked and ranked[0][0] >= MATCH:
            match = rewrite[ranked[0][1]]
            used.add(ranked[0][1])
            findings.append(Finding(KEPT, "condition", "The condition is still there.", source=where,
                                    rewrite=_span(rewrite_text, match.start, match.end)))
            continue
        near = max(clauses, key=lambda c: similarity(cond.stems, c.stems), default=None)
        mentioned = near is not None and similarity(cond.stems, near.stems) >= MATCH
        if mentioned and cond.kind == "exception" and "apply" in near.stems and near.force == "plain" and not near.negative:
            findings.append(Finding(CHANGED, "condition", "The original makes an exception here; the rewrite says the rule applies.",
                                    source=where, rewrite=_span(rewrite_text, near.start, near.end)))
        elif mentioned:
            findings.append(Finding(UNVERIFIED, "condition", "Mentioned, but no longer worded as a condition or exception.",
                                    source=where, rewrite=_span(rewrite_text, near.start, near.end)))
        elif cond.kind == "exception" and not any(r.kind != "if" for i, r in enumerate(rewrite) if i not in used):
            findings.append(Finding(MISSING, "condition", "This exception is not in the rewrite.", source=where))
        else:
            findings.append(Finding(UNVERIFIED, "condition", "We could not find this condition in the rewrite.", source=where))
    return findings


def check(source: str, rewrite: str) -> Report:
    """Compare a rewrite with its original."""
    source_clean, rewrite_clean = clean(source), clean(rewrite)
    findings = _compare_values(source_clean, rewrite_clean)
    findings += _compare_clauses(source_clean, rewrite_clean)
    findings += _compare_conditions(source_clean, rewrite_clean)
    order = {CHANGED: 0, ADDED: 1, MISSING: 2, UNVERIFIED: 3, KEPT: 4}
    findings.sort(key=lambda f: (f.severity != "high" and f.status in ALARMS, order[f.status],
                                 (f.source or f.rewrite)["start"]))
    # Show the reader's own characters, not the cleaned ones.
    for finding in findings:
        for part, text in ((finding.source, source), (finding.rewrite, rewrite)):
            if part:
                part["text"] = text[part["start"]:part["end"]]
    return Report(findings)
