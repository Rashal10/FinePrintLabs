"""Word-level helpers: number words, light stemming and plain-language synonyms."""

import re
from typing import List, Optional

_UNITS = ("zero one two three four five six seven eight nine ten eleven twelve thirteen "
          "fourteen fifteen sixteen seventeen eighteen nineteen").split()
_TENS = "twenty thirty forty fifty sixty seventy eighty ninety".split()

NUMBER_WORDS = {w: i for i, w in enumerate(_UNITS)}
NUMBER_WORDS.update({w: (i + 2) * 10 for i, w in enumerate(_TENS)})

_unit = "|".join(sorted(_UNITS[1:], key=len, reverse=True))
_tens = "|".join(_TENS)
WORD_NUMBER = (
    rf"(?:(?:{_unit})\s+hundred(?:\s+(?:and\s+)?(?:{_tens})(?:[-\s](?:{_unit}))?)?"
    rf"|(?:{_tens})(?:[-\s](?:{_unit}))?|(?:{_unit}))"
)


def parse_number(text: str) -> float:
    """'1,200.50', 'thirty' and 'one hundred eighty' all become numbers."""
    text = text.lower().strip()
    if text[0].isdigit():
        return float(text.replace(",", "").rstrip("."))
    total = 0
    for word in re.split(r"[-\s]+", text):
        if word == "hundred":
            total = max(total, 1) * 100
        elif word != "and":
            total += NUMBER_WORDS[word]
    return float(total)


# Each row is one idea. The first word is the canonical form.
_SYNONYMS = """
pay payment payments paid paying remit remittance remitted owe owed owing
send submit submitted submission file filed filing mail mailed deliver delivered delivery return returned transmit
give provide provided provides furnish furnished supply supplied grant granted available
tell notify notified notification notice notices inform informed advise advised report reported contact acknowledge acknowledged
complaint complaints complain complainant complainants
way method methods manner means ways
end terminate terminated terminates termination cancel cancelled canceled cancellation cancels discontinue stop stops stopped stopping
start commence commenced commencement commences begin begins beginning effective starts started
keep maintain maintained retain retained preserve store stored keeps
get receive received receipt receives obtain obtained acquire acquired
need require required requires requirement requirements necessary
use utilize utilized utilization used using uses
buy purchase purchased purchases purchaser
sell sold selling sale
help assist assistance assisted helps
ask request requested requests requesting
apply applied application applications applying applies
appeal appealed appeals dispute disputed contest hearing review reconsideration
decide decision determination determined determine decides
allow permit permitted allowed permission consent approval approve approved authorize authorized authorization
refuse deny denied denial reject rejected refused
refund refundable refunded refunds reimburse reimbursement reimbursed
fee fees charge charged charges penalty penalties fine fines surcharge
change modify modified modification amend amended amendment alter altered alteration alterations
move vacate vacated relocate leave
home dwelling residence premises apartment unit property house rental
car vehicle vehicles automobile cars
tenant lessee renter tenants renters
landlord lessor landlords
enter entry access entered enters
fix repair repaired repairs maintain maintenance
damage damages damaged destruction
rent rental rents
increase increased raise raised increases
extend extension extended extensions
renew renewal renewed renews
write written writing letter
show demonstrate proof prove evidence documentation document documents record records paperwork papers
choose choice select selected selects selection elect elected election pick
age aged old older
wrong error incorrect mistake errors
job employment work employed employee worker employees
boss employer company
doctor physician
benefit benefits
money funds sum
bill invoice statement
sublet sublease subleasing subletting sublets
sign execute executed signature signed
share disclose disclosed disclosure
live reside resides occupy occupied living
complete completed fill
begin commence
transfer assign assigned assignment
deposit deposits
pet pets animal animals
smoke smoking
attend attendance attends come appear appearance
respond response reply answer responds
late overdue past
tax taxes
interest
account accounts
"""
_CANONICAL = {}
for _row in _SYNONYMS.split("\n"):
    _words = _row.split()
    for _word in _words:
        _CANONICAL.setdefault(_word, _words[0])

STOPWORDS = set("""
a an the this that these those such said any all each every some other another same own
i you your yours we us our ours he she it its they them their his her who whom whose which what
and or but nor so if then than as at by for from in into of on onto to with within upon about under over
through during between among against per via up down out off again further
is are was were be been being am do does did done has have had having
shall must may can could should would will might not no never cannot nt ll re ve s t d
unless except provided until when where while whether because since however also only just
there here hereby herein hereof hereto hereunder thereof therein thereto therefor pursuant accordance
applicable respective aforementioned notwithstanding please make makes made making take takes
still also already order event case least most more less before after prior later earlier following amount first th st nd rd
respect regard purpose purposes
""".split())

# Real content, but too common to prove on its own that two clauses match.
GENERIC = set("day date days dates month year week time number form section need get person use party".split())

_WORD = re.compile(r"[a-z]+|\d[\d,]*(?:\.\d+)?", re.I)


def stem(word: str) -> str:
    word = word.lower()
    if word in _CANONICAL:
        return _CANONICAL[word]
    base = word
    for suffix in ("ations", "ation", "ions", "ion", "ments", "ment", "ings", "ing", "ies", "ied", "able", "ed", "es", "ly", "s"):
        if word.endswith(suffix) and len(word) - len(suffix) >= 3:
            base = word[: -len(suffix)] + ("y" if suffix in ("ies", "ied") else "")
            break
    if len(base) > 3 and base[-1] == base[-2] and base[-1] not in "ls":
        base = base[:-1]
    for form in (base, base + "e"):
        if form in _CANONICAL:
            return _CANONICAL[form]
    base = base.rstrip("e") if len(base) > 3 else base
    return _CANONICAL.get(base, base)


def content_stems(text: str) -> List[str]:
    """Ordered meaningful stems, with number words written as digits."""
    out: List[str] = []
    for match in _WORD.finditer(text):
        token = match.group().lower()
        if token[0].isdigit():
            out.append("%g" % float(token.replace(",", "")))
        elif token in NUMBER_WORDS:
            if token != "one":
                out.append("%g" % NUMBER_WORDS[token])
        elif token not in STOPWORDS and len(token) > 1:
            out.append(stem(token))
    return out


ROLES = {
    "tenant": "tenant lessee renter occupant resident",
    "landlord": "landlord lessor",
    "employee": "employee worker staff contractor",
    "employer": "employer company",
    "buyer": "buyer purchaser customer client consumer subscriber cardholder member user",
    "seller": "seller vendor merchant provider supplier retailer",
    "borrower": "borrower debtor",
    "lender": "lender creditor bank",
    "licensee": "licensee",
    "licensor": "licensor",
    "applicant": "applicant claimant taxpayer beneficiary recipient petitioner",
    "agency": "agency department irs commission bureau administration office board",
    "you": "you your",
    "we": "we us our",
}
_ROLE_OF = {w: role for role, words in ROLES.items() for w in words.split()}


def role_in(text: str) -> Optional[str]:
    """First party named in the text, e.g. 'The Lessee' -> 'tenant'."""
    for word in re.findall(r"[a-z]+", text.lower()):
        role = _ROLE_OF.get(word) or (_ROLE_OF.get(word[:-1]) if word.endswith("s") else None)
        if role:
            return role
    return None
