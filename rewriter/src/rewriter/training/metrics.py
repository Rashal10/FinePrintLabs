from typing import Dict, List

import textstat
from factlocker import check
from factlocker.compare import EXPERIMENTAL


def compute_fact_metrics(source_texts: List[str], output_texts: List[str]) -> Dict[str, float]:
    """How many facts each output kept, judged by FactLocker.

    "values" are amounts, dates, periods and similar. "wording" covers must/may/not, parties and
    conditions, which FactLocker itself treats as experimental.
    """
    kept = {"values": 0, "wording": 0}
    total = {"values": 0, "wording": 0}
    added = with_problems = 0
    for source, output in zip(source_texts, output_texts):
        report = check(source, output)
        with_problems += bool(report.problems)
        for finding in report.findings:
            if finding.source is None:
                added += finding.status == "added"
                continue
            group = "wording" if finding.kind in EXPERIMENTAL else "values"
            total[group] += 1
            kept[group] += finding.status == "kept"
    n = max(1, len(output_texts))
    return {
        "values_kept": kept["values"] / total["values"] if total["values"] else 1.0,
        "wording_kept": kept["wording"] / total["wording"] if total["wording"] else 1.0,
        "facts_added_per_output": added / n,
        "outputs_with_problems": with_problems / n,
    }


def compute_readability_improvement(source_texts: List[str], output_texts: List[str]) -> float:
    """Average drop in Flesch-Kincaid grade level. Blank outputs count as no improvement."""
    gains = [
        textstat.flesch_kincaid_grade(s) - textstat.flesch_kincaid_grade(o) if o.strip() else 0.0
        for s, o in zip(source_texts, output_texts)
    ]
    return sum(gains) / len(gains) if gains else 0.0


def compute_compression_ratio(source_texts: List[str], output_texts: List[str]) -> float:
    ratios = [len(o.split()) / max(1, len(s.split())) for s, o in zip(source_texts, output_texts)]
    return sum(ratios) / len(ratios) if ratios else 1.0


def compute_metrics(source_texts: List[str], output_texts: List[str]) -> Dict[str, float]:
    return {
        **compute_fact_metrics(source_texts, output_texts),
        "readability_improvement": compute_readability_improvement(source_texts, output_texts),
        "compression_ratio": compute_compression_ratio(source_texts, output_texts),
    }
