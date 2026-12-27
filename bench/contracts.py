"""Score the document reader on real contracts that lawyers have labelled (CUAD v1, The Atticus Project, CC BY 4.0).

    python bench/contracts.py path/to/cuad [--tune]

Download data.zip from https://github.com/TheAtticusProject/cuad and unpack it first. The contracts are not kept here.
Rules were adjusted on 60 contracts outside the test split (--tune). The test split is scored without looking at it first.
These are contracts between businesses, so leases, letters and consumer terms may give other results.
"""

import argparse
import json
import random
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "factlocker" / "src"))

from factlocker.api import MAX_READ  # noqa: E402
from factlocker.insights import deadlines, traps  # noqa: E402

# What the lawyers labelled -> what the reader should have pointed at
LOOKED_FOR = {
    "Renewal Term": {"Renews by itself"},
    "Notice Period To Terminate Renewal": {"Renews by itself", "Cancelling has a deadline", "deadline"},
    "Termination For Convenience": {"It can be ended early", "Cancelling has a deadline", "deadline"},
    "Cap On Liability": {"They limit what they owe you"},
    "Liquidated Damages": {"Fee or penalty"},
}


def overlaps(a, b):
    return a[0] < b[1] and b[0] < a[1]


def score(documents):
    found_in, present_in, missed, marked, clean = Counter(), Counter(), [], Counter(), Counter()
    for document in documents:
        text = document["paragraphs"][0]["context"]
        ours = defaultdict(list)
        for item in traps(text):
            ours[item["title"]].append((item["quote"]["start"], item["quote"]["end"]))
        for item in deadlines(text):
            ours["deadline"].append((item["quote"]["start"], item["quote"]["end"]))
        labels = {q["id"].split("__")[1]: [(a["answer_start"], a["answer_start"] + len(a["text"])) for a in q["answers"]]
                  for q in document["paragraphs"][0]["qas"]}
        for name, titles in LOOKED_FOR.items():
            if not labels.get(name):
                clean[name] += 1
                marked[name] += any(ours[t] for t in titles)
                continue
            present_in[name] += 1
            if any(overlaps(a, b) for t in titles for a in ours[t] for b in labels[name]):
                found_in[name] += 1
            else:
                start, end = labels[name][0]
                missed.append({"clause": name, "contract": document["title"], "text": " ".join(text[start:end].split())[:400]})
    return {"contracts": len(documents),
            "clauses": {n: {"found": found_in[n], "present": present_in[n], "marked_without_label": marked[n], "without_label": clean[n]} for n in LOOKED_FOR},
            "missed": missed}


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("cuad", type=Path)
    parser.add_argument("--tune", action="store_true", help="use the 60 tuning contracts and print what was missed")
    args = parser.parse_args()
    test = json.loads((args.cuad / "test.json").read_text(encoding="utf-8"))["data"]
    if args.tune:
        titles = {d["title"] for d in test}
        documents = [d for d in json.loads((args.cuad / "CUADv1.json").read_text(encoding="utf-8"))["data"]
                     if d["title"] not in titles and len(d["paragraphs"][0]["context"]) <= 60_000]
        random.Random(7).shuffle(documents)
        documents = documents[:60]
    else:
        documents = [d for d in test if len(d["paragraphs"][0]["context"]) <= MAX_READ]
    report = {"left_out_too_long": 0 if args.tune else len(test) - len(documents), **score(documents)}
    print(json.dumps({k: v for k, v in report.items() if args.tune or k != "missed"}, indent=1, ensure_ascii=False))
    if not args.tune:
        out = ROOT / "bench" / "reports" / "contracts.json"
        if out.exists():
            sys.exit(f"{out} exists. The test contracts were already scored; delete it only if you really mean to replace that score.")
        out.write_text(json.dumps(report, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
