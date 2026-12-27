#!/usr/bin/env python
"""Measure FactLocker: how many planted errors it catches, and how often it cries wolf.

    python bench/run.py bench/data/dev.jsonl
    python bench/run.py bench/data/test.jsonl --report bench/reports/test.json --rouge
"""

import argparse
import json
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "factlocker" / "src"))

from factlocker import check  # noqa: E402
from factlocker.compare import EXPERIMENTAL  # noqa: E402
from factlocker.mutate import mutate  # noqa: E402

# The launch gates cover the errors that hurt people most.
GROUPS = {
    "values": {"amount_times_10", "amount_nudged", "percent_changed", "period_changed", "unit_changed", "date_shifted"},
    "negation": {"negation_dropped", "negation_added"},
}
CRITICAL = set().union(*GROUPS.values())


def signature(finding):
    return (finding.status, finding.kind, finding.message, (finding.source or {}).get("start"))


def warned(report, mutation):
    """True when the reader sees "not verified" on the words that were changed."""
    end = mutation.start + max(1, len(mutation.after))
    return any(f.status != "kept" and f.rewrite and f.rewrite["start"] < end and f.rewrite["end"] > mutation.start
               for f in report.findings)


def evaluate(rows, verbose=False):
    caught, hinted, total = defaultdict(int), defaultdict(int), defaultdict(int)
    false_alarms, misses, facts, kept = [], [], 0, 0
    for row in rows:
        clean_report = check(row["source"], row["rewrite"])
        facts += sum(f.source is not None for f in clean_report.findings)
        kept += clean_report.counts["kept"]
        if clean_report.alarms:
            false_alarms.append({"id": row["id"], "alarms": [
                {"kind": f.kind, "message": f.message, "source": (f.source or {}).get("text"),
                 "rewrite": (f.rewrite or {}).get("text")} for f in clean_report.alarms]})
        known = {signature(f) for f in clean_report.findings}
        for m in mutate(row["source"], row["rewrite"]):
            report = check(row["source"], m.text)
            total[m.kind] += 1
            new = [f for f in report.findings if signature(f) not in known]
            if any(f in report.alarms for f in new):
                caught[m.kind] += 1
            else:
                shown = warned(report, m) or any(f.status == "unverified" for f in new)
                hinted[m.kind] += shown
                misses.append({"id": row["id"], "kind": m.kind, "before": m.before, "after": m.after, "silent": not shown})
    critical = sum(total[k] for k in CRITICAL)
    return {
        "pairs": len(rows),
        "planted_errors": sum(total.values()),
        "caught": round(sum(caught.values()) / max(1, sum(total.values())), 4),
        "caught_critical": round(sum(caught[k] for k in CRITICAL) / max(1, critical), 4),
        "critical_errors": critical,
        "silent": round(sum(m["silent"] for m in misses) / max(1, sum(total.values())), 4),
        "groups": {g: {"caught": sum(caught[k] for k in kinds), "total": sum(total[k] for k in kinds)} for g, kinds in GROUPS.items()},
        "false_alarm_rate": round(len(false_alarms) / max(1, len(rows)), 4),
        "facts_confirmed": round(kept / max(1, facts), 4),
        "by_kind": {k: {"caught": caught[k], "marked_unverified": hinted[k], "total": total[k]} for k in sorted(total)},
        "false_alarm_rate_values": round(sum(any(a["kind"] not in EXPERIMENTAL for a in f["alarms"]) for f in false_alarms) / max(1, len(rows)), 4),
        "false_alarms": false_alarms,
        "misses": misses,
    }


def auc(good, bad):
    """Chance that a good rewrite outscores a corrupted one. 0.5 is a coin flip."""
    wins = sum((g > b) + 0.5 * (g == b) for g in good for b in bad)
    return round(wins / max(1, len(good) * len(bad)), 4)


def rouge_baseline(rows):
    """ROUGE-L against the original, the only text available when checking someone else's summary."""
    from rouge_score import rouge_scorer
    scorer = rouge_scorer.RougeScorer(["rougeL"], use_stemmer=True)
    score = lambda a, b: scorer.score(a, b)["rougeL"].fmeasure
    good, bad, drops = [], [], []
    for row in rows:
        base = score(row["source"], row["rewrite"])
        good.append(base)
        for m in mutate(row["source"], row["rewrite"]):
            value = score(row["source"], m.text)
            bad.append(value)
            drops.append(score(row["rewrite"], m.text))
    return {"auc": auc(good, bad), "score_after_planted_error": round(sum(drops) / max(1, len(drops)), 4)}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("data")
    parser.add_argument("--report")
    parser.add_argument("--rouge", action="store_true")
    parser.add_argument("--verbose", action="store_true")
    args = parser.parse_args()
    rows = [json.loads(line) for line in open(args.data, encoding="utf-8") if line.strip()]
    result = evaluate(rows)
    if args.rouge:
        result["rouge"] = rouge_baseline(rows)
    print(f"{result['pairs']} pairs, {result['planted_errors']} planted errors")
    print(f"caught {result['caught']:.1%} | critical {result['caught_critical']:.1%} of {result['critical_errors']} | "
          f"no warning at all {result['silent']:.1%} | false alarms on {result['false_alarm_rate']:.1%} of good rewrites | facts confirmed {result['facts_confirmed']:.1%}")
    print(f"value checks alone: false alarms on {result['false_alarm_rate_values']:.1%} of good rewrites")
    print("gates:", {g: f"{n['caught']}/{n['total']}" for g, n in result["groups"].items()})
    for kind, n in result["by_kind"].items():
        print(f"  {kind:20} {n['caught']:4}/{n['total']:<4} (+{n['marked_unverified']} marked unverified)")
    if args.rouge:
        print("ROUGE-L:", result["rouge"])
    if args.verbose:
        for item in result["false_alarms"] + result["misses"]:
            print(json.dumps(item, ensure_ascii=False))
    if args.report:
        Path(args.report).parent.mkdir(parents=True, exist_ok=True)
        Path(args.report).write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
