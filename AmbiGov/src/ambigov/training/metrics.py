from typing import Dict, List
from dataclasses import dataclass

from ..extractors import extract_critical_elements


@dataclass
class CriticalElementRecall:
    dates: float
    legal_terms: float
    conditions: float
    overall: float


def compute_element_recall(source_texts: List[str], output_texts: List[str]) -> CriticalElementRecall:
    totals = {"dates": 0, "legal_terms": 0, "conditions": 0}
    preserved = {"dates": 0, "legal_terms": 0, "conditions": 0}
    
    for source, output in zip(source_texts, output_texts):
        src_elements = extract_critical_elements(source)
        out_elements = extract_critical_elements(output)
        
        totals["dates"] += len(src_elements.dates)
        preserved["dates"] += len(src_elements.dates & out_elements.dates)
        
        totals["legal_terms"] += len(src_elements.legal_terms)
        preserved["legal_terms"] += len(src_elements.legal_terms & out_elements.legal_terms)
        
        totals["conditions"] += len(src_elements.conditions)
        preserved["conditions"] += len(src_elements.conditions & out_elements.conditions)
    
    def safe_div(a, b):
        return a / b if b > 0 else 1.0
    
    date_recall = safe_div(preserved["dates"], totals["dates"])
    legal_recall = safe_div(preserved["legal_terms"], totals["legal_terms"])
    cond_recall = safe_div(preserved["conditions"], totals["conditions"])
    
    total = sum(totals.values())
    overall = safe_div(sum(preserved.values()), total) if total > 0 else 1.0
    
    return CriticalElementRecall(
        dates=date_recall,
        legal_terms=legal_recall,
        conditions=cond_recall,
        overall=overall,
    )


def compute_readability_improvement(source_texts: List[str], output_texts: List[str]) -> float:
    try:
        import textstat
    except ImportError:
        return 0.0
    
    source_scores = [textstat.flesch_kincaid_grade(t) for t in source_texts]
    output_scores = [textstat.flesch_kincaid_grade(t) for t in output_texts]
    
    improvements = [s - o for s, o in zip(source_scores, output_scores)]
    return sum(improvements) / len(improvements) if improvements else 0.0


def compute_compression_ratio(source_texts: List[str], output_texts: List[str]) -> float:
    source_lens = [len(t.split()) for t in source_texts]
    output_lens = [len(t.split()) for t in output_texts]
    
    ratios = [o / s if s > 0 else 1.0 for s, o in zip(source_lens, output_lens)]
    return sum(ratios) / len(ratios) if ratios else 1.0


def compute_metrics(source_texts: List[str], output_texts: List[str]) -> Dict:
    recall = compute_element_recall(source_texts, output_texts)
    readability = compute_readability_improvement(source_texts, output_texts)
    compression = compute_compression_ratio(source_texts, output_texts)
    
    return {
        "element_recall_overall": recall.overall,
        "element_recall_dates": recall.dates,
        "element_recall_legal": recall.legal_terms,
        "element_recall_conditions": recall.conditions,
        "readability_improvement": readability,
        "compression_ratio": compression,
    }
