#!/usr/bin/env python
"""Turn the downloaded public data into the files the app uses. Run tools/fetch.py first.

    python tools/medicines.py    # writes web/src/data/names.json and web/src/data/leaflets.json

Every sentence in leaflets.json is copied from an official leaflet. Nothing medical is written here.
"""

import collections
import datetime
import html
import json
import os
import re
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from names import SAME, Names

HERE = Path(__file__).resolve().parent
CACHE, OUT = HERE / ".cache", HERE.parent / "web" / "src" / "data"


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def concepts(tty):
    return [c["name"] for c in load(CACHE / f"rx-{tty}.json")["minConceptGroup"]["minConcept"]]


def us_products(names):
    """Brand -> ingredients, and ingredient -> usual tablet strengths, from RxNorm product names."""
    brands, strengths = {}, collections.defaultdict(set)
    for tty in ("SBD", "SCD"):
        for product in concepts(tty):
            brand = re.search(r"\[([^\]]+)\]$", product)
            body = re.sub(r"\s*\[[^\]]+\]$", "", product)
            parts = body.split(" / ")
            found = []
            for part in parts:
                m = re.match(
                    r"(?:\d[\d.]* (?:HR|ML|ACTUAT|MG|UNT)\s+)*(.*?)\s+(\d[\d.,]*)\s*(MG|MCG|UNT|MEQ|%)", part
                )
                found.append(
                    (names.one(m[1]) if m else names.one(part)) + ((m[2], m[3]) if m else (None, None))
                )
            if brand and all(ok for _, ok, *_ in found):
                brands.setdefault(brand[1], list(dict.fromkeys(n for n, *_ in found)))
            if (
                len(parts) == 1
                and found[0][1]
                and re.search(r"Oral (?:Tablet|Capsule)|(?:Tablet|Capsule)$", body)
                and found[0][3] in ("MG", "MCG", "UNT")
            ):
                value = float(found[0][2].replace(",", ""))
                strengths[found[0][0]].add((value, found[0][3]))
    return brands, {k: [neat(v, u) for v, u in sorted(s)][:12] for k, s in strengths.items()}


def neat(value, unit):
    if unit == "MG" and value < 0.3:
        return f"{round(value * 1000, 2):g} mcg"
    return f"{value:,.6g} {({'MG': 'mg', 'MCG': 'mcg', 'UNT': 'units'})[unit]}"


def text_of(page):
    t = page.read_text(encoding="utf-8", errors="ignore")
    t = html.unescape(re.sub(r"<[^>]+>", "|", re.sub(r"<(script|style).*?</\1>", " ", t, flags=re.S)))
    return re.sub(r"\s+", " ", re.sub(r"[\s|]*\|[\s|]*", "|", t))


CLASHES = {}  # brand -> its different recipes, for the report


def indian_products(names):
    rows = []
    for m in re.finditer(
        r"<td[^>]*>([^<]+)</td><td>([^<]+)</td><td>([^<]*)</td>",
        (CACHE / "brands/intas.html").read_text(encoding="utf-8", errors="ignore"),
    ):
        rows.append((m[1], m[2], "Intas"))
    sun = text_of(CACHE / "brands/sun.html").split("|")
    forms = {
        "TABLET",
        "CAPSULE",
        "INJECTION",
        "SYRUP",
        "SUSPENSION",
        "CREAM",
        "OINTMENT",
        "GEL",
        "DROPS",
        "EYE DROPS",
        "INHALER",
        "SACHET",
        "POWDER",
        "SOLUTION",
        "SPRAY",
        "LOTION",
        "ROTACAPS",
    }
    for i, cell in enumerate(sun):
        if cell.strip().upper() in forms and i > 2 and i + 1 < len(sun):
            rows.append((sun[i + 1], sun[i - 2], "Sun Pharma"))
    for page in sorted((CACHE / "brands").glob("abbott-*.html")):
        for m in re.finditer(r"\|Heading\|([^|]+)\|.{0,400}?MOLECULE:\|([^|]+)\|FORM:\|", text_of(page)):
            rows.append((m[1], m[2], "Abbott"))
    seen = {
        n for _, what, _ in rows for n, _ in names.split(what)
    }  # ingredients sold in India but not in the US
    mankind = [c.strip() for c in text_of(CACHE / "brands/mankind.html").split("|")]
    start = next(i for i, c in enumerate(mankind) if c == "Mahacef")
    cells, joined = mankind[start - 400 if start > 400 else 0 :], []
    for c in cells:  # a "+" at the end or start of a cell means the ingredients go on in the next one
        if joined and (joined[-1].endswith("+") or c.startswith("+")):
            joined[-1] += " " + c
        else:
            joined.append(c)
    for a, b in zip(joined, joined[1:]):
        if (
            2 < len(a) < 28
            and "+" not in a
            and not names.one(a)[1]
            and all(ok or n in seen for n, ok in names.split(b))
        ):
            rows.append((a, b, "Mankind"))
    path = CACHE / "brands/cipla.json"
    for heading, what in (json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}).values():
        heading = re.split(r"\s*(?:&|/|,|\band\b)\s*", re.sub(r"[^\x20-\x7e]", " ", heading))[
            0
        ]  # "Montair LC & Montair LC Kid"
        for _ in range(4):
            heading = re.sub(
                r"\s+(?:eye|ear|nasal|oral|drops?|ointment|rotacaps?|respules?|(?:hfa |cfc free )?inhaler|synchrobreathe|transcaps?|infusion|i\.?v\.?|i\.?m\.?|pfs|dt|od|pf|powder|for|dry|vials?|spray|shampoo|lotion|sachets?|granules|suppositor(?:y|ies)|gel|cream|tablets?|capsules?|injection|syrup|suspension|solution|kid|softgels?|\d+(?:\.\d+)?)\.?$",
                "",
                heading.strip(),
                flags=re.I,
            )
        what = re.sub(r"\s+(?:respirator|inhaler|dihydrate)\b", "", what, flags=re.I)
        if any(ok for _, ok in names.split(what)):
            rows.append((heading, what, "Cipla"))
    out, clash = {}, set()
    for brand, what, maker in rows:
        brand = tidy(brand)
        parts = names.split(what)
        if (
            not brand
            or not parts
            or len(parts) > 6
            or not any(ok for _, ok in parts)
            and len(parts) > 2
            or any(len(n) < 4 or len(n) > 40 for n, _ in parts)
            or "blank" in what.lower()
            or "device" in what.lower()
        ):
            continue
        if names.one(brand)[1]:
            continue  # the "brand" is just the medicine's own name
        got = [n for n, _ in parts]
        if brand in out and set(out[brand][0]) != set(got):
            clash.add(brand)
            CLASHES.setdefault(brand, [out[brand][0]]).append(got)
        out.setdefault(brand, (got, maker))
    for brand in clash:  # one name for two different recipes: ask the person instead of guessing
        del out[brand]
    for source, group in load(HERE / "india.json").items():
        for brand, what in group["brands"].items():
            out[brand] = ([n for n, _ in names.split(what)], source)
    return out, clash


def tidy(brand):
    b = re.sub(r"[®™*]", "", brand).strip()
    b = re.sub(r"\s+\d[\d.,/]*\s*(?:mg|mcg|ml|gm|g|iu|%).*$", "", b, flags=re.I)
    b = re.sub(
        r"\s+(?:tablets?|tab|capsules?|cap|injection|inj\.?|syrup|suspension|cream|gel|drops|ointment|lotion|solution)\.?$",
        "",
        b,
        flags=re.I,
    ).strip(" .-")
    if not re.fullmatch(r"[A-Za-z][A-Za-z0-9 .'\-]{2,26}", b):
        return ""
    return " ".join(
        w if len(w) < 4 and w.isupper() else w.capitalize() if w.isupper() or w.islower() else w
        for w in b.split()
    )


STOP = r"(?=(?:What|How|Who|When|Where|Why|Should|Can|Do) [^.?]{5,90}\?|General information|Keep [^.]{3,60} out of the reach|Ingredients|Manufactured|Distributed|$)"
QUESTIONS = {
    "uses": r"What (?:is|are) (?!the)(?![^?]{0,40}(?:side effects|ingredients|most important))[^?]{3,90}\?",
    "important": r"What is the most important information[^?]{0,120}\?",
    "how": r"How (?:should|do|will|must) (?:I|you|my child|your child)[^?]{0,40}(?:take|use|receive|inject|give|apply)[^?]{0,70}\?",
    "avoid": r"What should (?:I|you) avoid[^?]{0,80}\?",
    "effects": r"What are the (?:possible|most common|common)[^?]{0,60}side effects[^?]{0,60}\?",
    "keep": r"How should (?:I|you) store[^?]{0,80}\?",
}
TITLES = r"^(?:\d+(?:\.\d+)*\s+)?(?:INDICATIONS? (?:AND|&) USAGE|INDICATIONS?|DOSAGE (?:AND|&) ADMINISTRATION|CONTRAINDICATIONS?|WARNINGS?(?: AND PRECAUTIONS)?|ADVERSE REACTIONS|DRUG INTERACTIONS|HOW SUPPLIED(?:/STORAGE AND HANDLING)?|STORAGE AND HANDLING|PATIENT COUNSELING INFORMATION|BOXED WARNING|Uses?|Purpose|Warnings?|Directions|Other information)\s*:?\s*"
REFER = re.compile(
    r"\s*\[\s*see[^\]]*\]|\s*\(\s*\d+(?:\.\d+)*(?:\s*,\s*\d+(?:\.\d+)*)*\s*\)|\s*\(\s*see [^)]*\)", re.I
)


def clean(text):
    t = REFER.sub("", re.sub(r"\s+", " ", text)).replace(" ,", ",").replace(" .", ".")
    return re.sub(TITLES, "", t).strip()


def cut(text, most):
    """The first whole sentences, up to `most` letters."""
    if len(text) <= most:
        return text
    at = max(text.rfind(p, 0, most) for p in (". ", "? ", "! ", "; ", "• ", " • "))
    return text[: at + 1 if at > most * 0.4 else text.rfind(" ", 0, most)].strip() + " …"


def sentences(text):
    parts = re.split(r"(?<=[.!?])\s+(?=[A-Z•(])|\s*[•●▪]\s*|(?<=[a-z])\s+(?=\d{1,2}\.\d{1,2}\s+[A-Z])", text)
    return [p.strip() for p in parts if len(p.strip()) > 20]


def section(label, *keys):
    return " ".join(clean(t) for k in keys for t in label.get(k, []))


def leaflet(label, kind):
    patient = " ".join(
        clean(t)
        for k in (
            "spl_medguide",
            "spl_patient_package_insert",
            "spl_unclassified_section",
            "information_for_patients",
        )
        for t in label.get(k, [])
    )
    out = {}
    for key, ask in QUESTIONS.items():
        found = [m[2].strip(" :") for m in re.finditer(f"({ask})\\s*(.*?){STOP}", patient)]
        found = [
            t for t in found if len(t) > 40 and t[0] not in "\"”'),.;"
        ]  # the question also turns up inside other sentences
        if found:
            out[key] = cut(found[0], 900)
    sents = sentences(patient + " " + section(label, "dosage_and_administration"))
    missed = [
        i
        for i, s in enumerate(sents)
        if re.search(
            r"miss(?:ed)? (?:a |your |the |any )?(?:[a-z]+ )?dos(?:e|es|ing)|dose is missed|forget to (?:take|use)",
            s,
            re.I,
        )
    ]
    if missed:
        run = " ".join(sents[missed[0] : missed[0] + 3])
        stop = re.search(
            r"(?<=[.!?]) (?=If you (?:take too much|have taken|overdose)|In case of overdose|Call your)", run
        )
        out["missed"] = cut(run[: stop.start()] if stop else run, 520)
    for key, keys, most in (
        ("uses", ("indications_and_usage", "purpose"), 600),
        ("how", ("dosage_and_administration",) if kind == "otc" else (), 600),
        ("effects", ("adverse_reactions",) if kind == "rx" else ("stop_use",), 600),
        ("keep", ("storage_and_handling",), 400),
    ):
        if key not in out and (t := section(label, *keys)):
            out[key], out["plain_" + key] = cut(t, most), 0  # the doctors' part of the leaflet
    if "keep" not in out:
        m = re.search(
            r"(Store (?:at|below|between|in|under|up)[^.]*(?:\.\s*\d+[^.]*)?\.)",
            section(label, "how_supplied"),
        )
        if m:
            out["keep"] = cut(m[1], 300)
    if box := section(label, "boxed_warning"):
        out["box"] = cut(re.sub(r"^WARNING\s*:?\s*", "", box), 900)
    if kind == "otc" and (w := section(label, "warnings")):
        out["warn"] = cut(w, 900)
    if no := section(label, "contraindications"):
        out["not"] = cut(no, 500)
    return out


def pick(labels, name):
    """The best leaflet for one ingredient: taken by mouth, only that ingredient, with a patient part, newest."""

    def score(item):
        label, _ = item
        patient = any(k in label for k in ("spl_medguide", "spl_patient_package_insert"))
        return (
            len(label["substance"]) <= 1,
            "ORAL" in label["route"],
            patient,
            "drug_interactions" in label,
            label.get("effective_time", ""),
        )

    return max(labels, key=score)


STRONG = re.compile(
    r"contraindicated|must not|should not be (?:used|taken|co-?administered|given|combined|administered)|do not (?:take|use|administer|co-?administer|start|give|initiate)|never (?:take|use)",
    re.I,
)
AVOID = re.compile(
    r"\bavoid|not recommended|life-?threatening|fatal|serious|severe|death|discontinue|should be avoided",
    re.I,
)
# What the pair can do to someone. These count as a warning even when the leaflet's tone is calm ("monitor for bleeding").
HARM = re.compile(
    r"bleed|hemorrhag|haemorrhag|blood loss|serotonin syndrome|serotonergic|qtc?\b|torsade|arrhythmia|respiratory depress|hyperkal|serum potassium|rhabdomyolysis|myopathy|(?:lithium|digoxin|digitalis|methotrexate|theophylline|phenytoin)[^.]{0,40}toxic|nephrotox|renal (?:failure|function)|kidney (?:failure|damage)|hypoglyc|hypotens|profound sedation|excessive sedation|CNS depress|cns-depress|seizure|neutropenia|myelosuppress|unintended pregnan|contraceptive fail|with caution|ask (?:a|your) doctor",
    re.I,
)
CARE = re.compile(
    r"increas|decreas|reduc|risk|caution|monitor|toxic|bleed|potentiat|enhanc|interact|adjust|lower|elevat|closely|careful|tell your|ask (?:a|your) doctor|inhibit|impair|diminish|interfer|antagoni|additive|prolong|separat|hours (?:before|after|apart)|syndrome|\bbind|absor",
    re.I,
)
FINE = re.compile(
    r"failed to (?:identify|show|demonstrate)|no dos(?:ing|age|e) adjust|no (?:clinically |drug[- ]drug |drug )?(?:significant|relevant|important|meaningful|apparent|effect|dos(?:e|age) adjustment|evidence|interaction|clinically|pharmacokinetic|change)|did not|does not (?:affect|alter|interact|appear|change|significantly)|do not (?:affect|alter|interact)|not (?:significantly|affected|altered|been (?:shown|established|associated))|"
    r"without (?:any )?(?:clinically )?(?:significant|effect)|were not (?:affected|altered|observed)|had no|have no|has no|unaffected|unchanged|minimal effect|in (?:rats|mice|dogs|rabbits)|in vitro|substitut|instead of|compared (?:to|with)|placebo|clinical (?:trial|stud)|resistan|isolates|metabolite of|half-life|allergic|hypersensitiv|urticaria|contains an NSAID|adjustment is not (?:recommended|needed|necessary|required)|not (?:necessary|required)|ulcers? induced|pregnant women to",
    re.I,
)
ALLERGY = re.compile(r"allergic|allergy|hypersensitiv|urticaria|pregnant women to|contains an NSAID", re.I)
WHERE = (
    "boxed_warning",
    "contraindications",
    "drug_interactions",
    "warnings_and_cautions",
    "warnings",
    "do_not_use",
    "ask_doctor",
    "ask_doctor_or_pharmacist",
    "information_for_patients",
)


# The name is there, but the sentence isn't about taking the two together.
CHEMICAL = re.compile(
    r"reuptake of|release of|levels of|uptake of|concentrations? of adenosine|adenosine, a potent|deplet",
    re.I,
)
ASIDE = {
    "steroid": r"(?:initiat\w+|administer|start|treat\w*|therapy|managed?)[^.]{0,30}(?:corticosteroid|steroid)s?|topical (?:cortico)?steroid|steroids? (?:should|may|can) be (?:given|used|initiated)",
    "sedative": r"addiction|dependen|withdrawal|potent CNS depressant|make a child sleepy",
    "benzo": r"addiction|withdrawal, recent|parenteral benzodiazepines",
    "opioid": r"at the opioid level|opioid[- ]induced hyperalgesia|opioid rotation|\bOIH\b",
    "insulin": r"NPH-?\s?insulin",
    "diuretic": r"attenuate potassium loss",
    "acei": r"activity of the renin",
    "arb": r"activity of the renin",
}
TOGETHER = re.compile(
    r"concomit|concurr|co-?admin|combin|together|simultaneous|with other|also tak|taking|receiving|interact|additive|potentiat|enhanc",
    re.I,
)


# Whole sentences that are about something else: heart surgery, how a study was split up, a third medicine.
ELSEWHERE = re.compile(
    r"\bCABG\b|coronary artery bypass|were grouped (?:as|by)|(?:aspirin|NSAID)[- ](?:sensitiv|intoleran|induced ulcer|associated (?:gastric )?ulcer)|risk of NSAID|sedative effects of|and sedative effects|calcineurin inhibitor should|supplements? (?:if|as|when|may be) (?:necessary|needed|required)",
    re.I,
)
THIRD = ("lithium", "aliskiren", "ketorolac", "tizanidine", "cisapride", "pimozide", "rivaroxaban", "digoxin")


def third(s, me, other, group, span):
    """ "Do not take aliskiren with ARBs" in an ACE inhibitor's leaflet says nothing about ACE inhibitors with ARBs."""
    if group is None:
        return False
    near = s[max(0, span[0] - 120) : span[1] + 120].lower()
    return any(
        t in near
        and t not in me
        and t not in other
        and re.search(
            rf"(?:co-?administer|risk of|use(?: of)?|administration of|contraindicated)[^.;:]{{0,25}}{t}|{t} (?:toxicity|contraindicated)",
            near,
        )
        for t in THIRD
    )


def aside(s, group, other, span, known):
    if ELSEWHERE.search(s[max(0, span[0] - 160) : span[1] + 160]):
        return True
    if group is None:
        return other in ("dopamine", "norepinephrine", "epinephrine", "serotonin") and bool(
            CHEMICAL.search(s)
        )
    if (named := re.match(r"s?\s*:\s*([a-z]+)", s[span[1] :], re.I)) and named[1].lower() in known:
        return True  # "Anticoagulant: rivaroxaban" is about rivaroxaban only
    pattern = ASIDE.get(group)
    return bool(
        pattern
        and re.search(pattern, s, re.I)
        and (group in ("steroid", "insulin", "diuretic", "acei", "arb") or not TOGETHER.search(s))
    )


def near_strong(s, span):
    """ "Do not use" counts for this medicine only when it stands close to its name."""
    return any(
        m.start() - span[1] < 160
        and span[0] - m.end() < 160
        and not re.search(r"•|\bAsk a doctor", s[min(m.end(), span[1]) : max(m.start(), span[0])])
        and not re.match(r"[^.]{0,30}make a child sleepy", s[m.end() :], re.I)
        for m in STRONG.finditer(s)
    )


def mentions(label, me, finder, groups):
    """Sentences in this leaflet that warn about another medicine: other -> [level, sentence, group]."""
    found = {}
    mine = {g for g, v in groups.items() if me in v["set"]}
    groups_known = {n for v in groups.values() for n in v["set"]}
    for where in WHERE:
        for text in label.get(where, []):
            run = sentences(clean(text))
            for i, s in enumerate(run):
                if (
                    ALLERGY.search(s)
                    or FINE.search(s)
                    and not STRONG.search(s)
                    or not CARE.search(s)
                    and not STRONG.search(s)
                    and not AVOID.search(s)
                ):
                    continue
                strong_place = where in ("contraindications", "do_not_use")
                calm = (
                    2
                    if AVOID.search(s)
                    or HARM.search(s)
                    or where in ("boxed_warning", "ask_doctor", "ask_doctor_or_pharmacist")
                    else 1
                )
                hits = {}
                for m in finder.finditer(s):
                    group = next((g for g in groups if m.lastgroup == "g_" + g), None)
                    if not group:
                        hits[m[0].lower()] = (None, m.span())
                    elif group not in mine or group in ("qt", "sedative", "nsaid", "anticoagulant"):
                        for other in groups[group]["set"]:
                            hits.setdefault(other, (group, m.span()))
                for other, (group, span) in hits.items():
                    if other == me or me in other or other in me:
                        continue
                    if aside(s, group, other, span, groups_known) or third(s, me, other, group, span):
                        continue
                    level = (
                        3 if strong_place or near_strong(s, span) else max(calm, 2 if STRONG.search(s) else 1)
                    )
                    quote = window(s, span)
                    if (
                        i + 1 < len(run)
                        and len(quote) + len(run[i + 1]) < 330
                        and re.match(
                            r"(?:Administer|Avoid|Monitor|Separate|Take|Reduce|Do not|Use the lowest|Limit|Consider|If)\b",
                            run[i + 1],
                        )
                    ):
                        quote += " " + run[i + 1]  # what the leaflet says to do about it
                    rank = (level, group is None, -abs(len(quote) - 160))
                    if other not in found or rank > found[other][0]:
                        found[other] = (rank, level, quote, group)
    return {o: v[1:] for o, v in found.items()}


def window(s, span, most=360):
    """A long run of text is cut around the name, with … where something was left out."""
    if len(s) <= most:
        return s
    a = max(0, span[0] - most // 2)
    b = min(len(s), a + most)
    a = s.find(" ", a) + 1 if a else 0
    b = s.rfind(" ", 0, b) if b < len(s) else b
    return ("… " if a else "") + s[a:b] + (" …" if b < len(s) else "")


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    everything = concepts("IN")
    names = Names(everything)
    for target in {p for v in SAME.values() for p in v.split(" + ")} - {"dosulepin"}:
        if target not in names.known:
            print("international name points nowhere:", target)
    brands, strengths = us_products(names)
    indian, clash = indian_products(names)

    labels = collections.defaultdict(list)
    for path in sorted((CACHE / "labels").glob("*.json")):
        kind = path.name.split("-")[0]
        for label in load(path):
            parts = names.split(" + ".join(label["generic"][:1]))
            if len(parts) == 1 and parts[0][1]:
                labels[parts[0][0]].append((label, kind))
    groups = {
        g: v
        | {
            "set": [
                n for n in (re.split(r"[ |]", v["in"]) if "|" not in v["in"] else split_mixed(v["in"], names))
            ]
        }
        for g, v in load(HERE / "groups.json").items()
    }
    for g, v in groups.items():
        for n in v["set"]:
            if n not in names.known and n not in {i for got, _ in indian.values() for i in got}:
                print(f"group {g}: no such ingredient {n!r}")

    plain = sorted(set(labels) | {n for v in groups.values() for n in v["set"]}, key=len, reverse=True)
    plain = [
        n
        for n in plain
        if len(n) > 4
        and n
        not in (
            "water",
            "alcohol",
            "oxygen",
            "sodium",
            "potassium",
            "calcium",
            "magnesium",
            "insulin",
            "glucose",
            "dextrose",
            "menthol",
            "phosphorus",
            "histamine",
            "urea",
            "estrogen",
            "sodium chloride",
            "nitrogen",
            "titanium dioxide",
        )
    ]
    pattern = (
        r"\b(?:"
        + "|".join(f"(?P<g_{g}>{v['words']})" for g, v in groups.items())
        + "|"
        + "|".join(map(re.escape, plain))
        + r")\b"
    )

    pack, texts, index, pairs = {}, [], {}, {}
    with ProcessPoolExecutor(
        max(1, (os.cpu_count() or 4) - 2), initializer=ready, initargs=(groups, pattern)
    ) as pool:
        for name, body, label, merged in pool.map(read_one, sorted(labels.items()), chunksize=8):
            if not body or not any(body.get(k) for k in ("uses", "how", "warn")):
                continue
            pack[name] = {
                "id": label["set_id"],
                "date": label["effective_time"],
                "by": (label["maker"] or [""])[0],
            } | body
            for other, ((level, quote, group), source, date) in merged.items():
                if (quote, source) not in index:
                    index[quote, source] = len(texts)
                    texts.append([quote, source, date])
                pairs.setdefault(name, {})[other] = [level, index[quote, source]] + ([group] if group else [])

    serious = load(HERE / "serious.json")
    sets = serious["sets"]

    def grow(words):
        return [n for w in words.split() for n in (sets[w[1:]].split() if w[0] == "@" else [w])]

    write(
        "names.json",
        {
            "date": datetime.date.today().isoformat(),
            "rxnorm": load(CACHE / "version.json").get("version", ""),
            "ingredients": sorted(
                n
                for n in names.known
                if not re.search(r"allergenic|pollen|\bextract\b.*\d|vaccine|antigen|virus", n)
            ),
            "same": {k: v for k, v in SAME.items() if k != v},
            "strengths": strengths,
            "us": {b: i for b, i in sorted(brands.items())},
            "in": {b: i for b, (i, _) in sorted(indian.items())},
            "groups": {
                g: {"name": v["name"], "in": v["set"] + (["insulin"] if g == "insulin" else [])}
                for g, v in groups.items()
            },
        },
    )
    write(
        "leaflets.json",
        {
            "date": datetime.date.today().isoformat(),
            "leaflets": pack,
            "texts": texts,
            "pairs": pairs,
            "serious": {
                "source": serious["source"],
                "link": serious["link"],
                "pairs": [[grow(a), grow(b)] for a, b in serious["pairs"]],
            },
        },
    )
    write_report(brands, indian, clash, pack, pairs)


READER = {}


def ready(groups, pattern):
    READER.update(groups=groups, finder=re.compile(pattern, re.I))


def read_one(job):
    name, labels = job
    label, kind = pick(labels, name)
    merged = {}
    for other_label, _ in labels[:3]:  # another maker's leaflet for the same medicine often says more
        for other, hit in mentions(other_label, name, READER["finder"], READER["groups"]).items():
            if other not in merged or hit[0] > merged[other][0][0]:
                merged[other] = (hit, other_label["set_id"], other_label["effective_time"])
    return name, leaflet(label, kind), {k: label[k] for k in ("set_id", "effective_time", "maker")}, merged


def split_mixed(text, names):
    """'mefenamic acid|naproxen' style lists: names with spaces are closed off by |."""
    out = []
    for piece in text.split("|"):
        words = piece.split()
        while words:
            for n in range(len(words), 0, -1):
                if " ".join(words[:n]).lower() in names.known or n == 1:
                    out.append(" ".join(words[:n]).lower())
                    words = words[n:]
                    break
    return out


def write(name, data):
    path = OUT / name
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{name}: {path.stat().st_size / 1e6:.2f} MB")


def write_report(brands, indian, clash, pack, pairs):
    by = collections.Counter(m for _, m in indian.values())
    print(
        f"US brands {len(brands)}, Indian brands {len(indian)} {dict(by)}, left out because two recipes share a name {len(clash)}"
    )
    print(
        f"leaflets {len(pack)}; with a patient part {sum('important' in p or 'avoid' in p for p in pack.values())}; missed dose {sum('missed' in p for p in pack.values())}; pairs {sum(map(len, pairs.values()))}"
    )


if __name__ == "__main__":
    main()
