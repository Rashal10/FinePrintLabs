#!/usr/bin/env python
"""Draw random passages from the Code of Federal Regulations (public domain) to rewrite by hand.

    python bench/sample.py passages.json --seed 20261228

The parts below were not used for tuning. Picking at random keeps us from choosing text the checker finds easy.
"""

import argparse
import html
import json
import random
import re
import urllib.request
from concurrent.futures import ThreadPoolExecutor

DATE = "2026-01-02"
PARTS = [("12", "1024"), ("16", "433"), ("16", "455"), ("49", "375"), ("14", "382"), ("45", "164"), ("42", "435"), ("40", "745"),
         ("24", "100"), ("34", "668"), ("29", "541"), ("29", "785"), ("42", "483"), ("16", "453"), ("16", "435"), ("20", "655")]
VALUE = re.compile(r"\$\d|\d\s*(?:%|percent)|\b(?:January|February|March|April|June|July|August|September|October|November|December) \d", re.I)
URL = "https://www.ecfr.gov/api/renderer/v1/content/enhanced/{date}/title-{title}?part={part}"
RULE = re.compile(r"\b(?:shall|must|may|will|not|no|unless|except|within)\b|\d", re.I)


def passages(pair):
    title, part = pair
    request = urllib.request.Request(URL.format(date=DATE, title=title, part=part), headers={"User-Agent": "Mozilla/5.0"})
    page = urllib.request.urlopen(request, timeout=60).read().decode("utf-8")
    out = []
    for block in re.findall(r"<p[^>]*>(.*?)</p>", page, re.S):
        text = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", block))).strip()
        text = re.sub(r"^(?:\(\w{1,5}\)\s*)+", "", text)
        if 120 <= len(text) <= 520 and text[-1] == "." and RULE.search(text) and "FR " not in text:
            out.append(text)
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("out")
    parser.add_argument("--seed", type=int, required=True)
    parser.add_argument("--per-part", type=int, default=4)
    parser.add_argument("--values", action="store_true", help="only passages with an amount, percentage or date")
    args = parser.parse_args()
    rng, rows = random.Random(args.seed), []
    with ThreadPoolExecutor(4) as pool:
        pages = list(pool.map(passages, PARTS))
    for (title, part), found in zip(PARTS, pages):
        if args.values:
            found = [t for t in found if VALUE.search(t)]
        rows += [{"cite": f"{title} CFR part {part}", "text": t} for t in rng.sample(found, min(args.per_part, len(found)))]
        print(title, part, len(found))
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(rows, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
