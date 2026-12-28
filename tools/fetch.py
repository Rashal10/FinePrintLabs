#!/usr/bin/env python
"""Download the public medicine data that tools/medicines.py turns into web/src/data. Needs only Python.

    python tools/fetch.py        # about 15 minutes the first time; stops and continues where it left off

Names come from RxNorm (US National Library of Medicine), leaflets from openFDA (US Food and Drug Administration).
openFDA allows 1,000 requests a day without a key, so this keeps every answer in tools/.cache.
"""

import html
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

CACHE = Path(__file__).resolve().parent / ".cache"
NAMES = "https://rxnav.nlm.nih.gov/REST/Prescribe/allconcepts.json?tty="
LABEL = "https://api.fda.gov/drug/label.json?"
KEEP = (
    "boxed_warning",
    "indications_and_usage",
    "purpose",
    "contraindications",
    "warnings",
    "warnings_and_cautions",
    "do_not_use",
    "ask_doctor",
    "ask_doctor_or_pharmacist",
    "stop_use",
    "when_using",
    "pregnancy_or_breast_feeding",
    "drug_interactions",
    "adverse_reactions",
    "information_for_patients",
    "spl_medguide",
    "spl_patient_package_insert",
    "spl_unclassified_section",
    "how_supplied",
    "storage_and_handling",
    "dosage_and_administration",
    "overdosage",
    "set_id",
    "effective_time",
)


def get(url: str, tries: int = 5) -> bytes | None:
    for n in range(tries):
        try:
            return urllib.request.urlopen(url, timeout=90).read()
        except urllib.error.HTTPError as error:
            if error.code == 404:
                return None
            wait = 60 if error.code == 429 else 3 * (n + 1)
        except OSError:
            wait = 3 * (n + 1)
        time.sleep(wait)
    sys.exit(f"Could not download {url}")


def cached(name: str, url: str) -> dict:
    path = CACHE / name
    if not path.exists():
        path.write_bytes(get(url) or b"{}")
    return json.loads(path.read_text(encoding="utf-8"))


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:90]


def label(term: str, kind: str) -> str:
    """The newest full leaflets for one generic name, cut down to the parts we use."""
    path = CACHE / "labels" / f"{kind}-{slug(term)}.json"
    if path.exists():
        return ""
    product = "HUMAN PRESCRIPTION DRUG" if kind == "rx" else "HUMAN OTC DRUG"
    query = f'openfda.generic_name.exact:"{term}" AND openfda.product_type.exact:"{product}"'
    raw = get(LABEL + urllib.parse.urlencode({"search": query, "sort": "effective_time:desc", "limit": 3}))
    save(path, raw)
    time.sleep(0.6)
    return term


def save(path: Path, raw: bytes | None):
    out = []
    for r in json.loads(raw)["results"] if raw else []:
        fda = r.get("openfda", {})
        out.append(
            {k: r[k] for k in KEEP if k in r}
            | {
                "generic": fda.get("generic_name", []),
                "brand": fda.get("brand_name", [])[:3],
                "substance": fda.get("substance_name", []),
                "route": fda.get("route", []),
                "maker": fda.get("manufacturer_name", [])[:1],
                "class": fda.get("pharm_class_epc", []),
            }
        )
    path.write_text(json.dumps(out, ensure_ascii=False), encoding="utf-8")


MAKERS = {
    "sun": "https://sunpharma.com/india-products/",
    "intas": "https://www.intaspharma.com/products/",
    "mankind": "https://www.mankindpharma.com/products/all-products/",
} | {f"abbott-{c}": f"https://www.abbott.in/products/{c}.html" for c in "abcdefghijklmnopqrstuvwxyz"}


def makers():
    """Product lists that Indian manufacturers publish themselves."""
    (CACHE / "brands").mkdir(exist_ok=True)
    for name, url in MAKERS.items():
        path = CACHE / "brands" / f"{name}.html"
        if not path.exists():
            path.write_bytes(
                urllib.request.urlopen(
                    urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=60
                ).read()
            )


def cipla():
    """Cipla has one page per product: the brand in the heading and its ingredients below it."""
    path, pages = CACHE / "brands" / "cipla.json", {}
    if path.exists():
        return

    def read(url):
        request = urllib.request.Request(
            urllib.parse.quote(html.unescape(url), safe=":/%&?="), headers={"User-Agent": "Mozilla/5.0"}
        )
        return urllib.request.urlopen(request, timeout=30).read().decode("utf-8", "ignore")

    def product(url):
        try:
            page = read(url)
        except OSError:
            return
        found = [
            re.search(pattern, page)
            for pattern in (r'<div class="prod-info"><h1>(.*?)</h1>', r'class="prod-molecule">(.*?)</div>')
        ]
        if all(found):
            pages[url] = [html.unescape(re.sub(r"<[^>]+>", " ", m[1])).strip() for m in found]

    urls = sorted(
        {
            u
            for u in re.findall(r"<loc>([^<]+)", read("https://www.ciplamed.com/sitemap-pages.xml"))
            if "/product-index/" in u
        }
    )
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(product, urls))
    path.write_text(json.dumps(pages, ensure_ascii=False), encoding="utf-8")


def missing():
    """Medicines named in our groups and in the experts' list that are too rare for the common list."""
    here = CACHE.parent
    wanted = {
        w
        for g in json.loads((here / "groups.json").read_text(encoding="utf-8")).values()
        for w in re.split(r"[ |]", g["in"])
    }
    serious = json.loads((here / "serious.json").read_text(encoding="utf-8"))
    wanted |= {
        w
        for side in [*serious["sets"].values(), *(x for pair in serious["pairs"] for x in pair)]
        for w in side.split()
        if w[0] != "@"
    }
    have = {p.name.split("-", 1)[1] for p in (CACHE / "labels").glob("*.json")}
    for name in sorted(w for w in wanted if len(w) > 5 and not any(h.startswith(slug(w)) for h in have)):
        raw = get(
            LABEL
            + urllib.parse.urlencode(
                {"search": f'openfda.generic_name:"{name}"', "sort": "effective_time:desc", "limit": 3}
            )
        )
        save(CACHE / "labels" / f"rx-{slug(name)}.json", raw)
        print("extra", name, bool(raw), flush=True)
        time.sleep(0.4)


def main():
    (CACHE / "labels").mkdir(parents=True, exist_ok=True)
    makers()
    cipla()
    for tty in ("IN", "BN", "SCD", "SBD"):
        cached(f"rx-{tty}.json", NAMES + tty)
    cached("version.json", "https://rxnav.nlm.nih.gov/REST/version.json")
    known = {c["name"].lower() for c in cached("rx-IN.json", "")["minConceptGroup"]["minConcept"]}
    jobs = []
    for kind, product, most in (("rx", "HUMAN PRESCRIPTION DRUG", 1000), ("otc", "HUMAN OTC DRUG", 300)):
        query = urllib.parse.urlencode(
            {
                "search": f'openfda.product_type.exact:"{product}"',
                "count": "openfda.generic_name.exact",
                "limit": 1000,
            }
        )
        for row in cached(f"generic-{kind}.json", LABEL + query)["results"][:most]:
            words = re.sub(r"[^a-z0-9 -]", " ", row["term"].lower()).split()
            if "and" in words or "," in row["term"] or row["count"] < 3:
                continue
            if any(" ".join(words[:n]) in known for n in range(1, min(len(words), 4) + 1)):
                jobs.append((row["term"], kind))
    print(len(jobs), "leaflets to look up")
    with ThreadPoolExecutor(3) as pool:
        for n, term in enumerate(pool.map(lambda j: label(*j), jobs), 1):
            if n % 50 == 0:
                print(n, term, flush=True)
    missing()


if __name__ == "__main__":
    main()
