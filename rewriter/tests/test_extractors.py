import json

import pytest

from rewriter.data.dataset import SimplificationDataset
from rewriter.data.preprocessing import preprocess_document, split_into_sections, split_to_fit
from rewriter.extractors import SectionParser


@pytest.mark.parametrize("text, expected", [
    ("Payment is due by the 15th of each month.", "deadlines"),
    ("Reply within thirty (30) days.", "deadlines"),
    ("The applicant shall provide all documents.", "obligations"),
    ("A late fee and a penalty apply.", "penalties"),
    ('"Tenant" means the person who rents.', "definitions"),
    ("We welcome feedback from the baby group.", "general"),  # not "fee" or "by"
])
def test_section_types_use_whole_words(text, expected):
    assert SectionParser().classify_section(text) == expected


@pytest.mark.parametrize("text", [
    "Read this first.\n\n1. You must pay $25.\n2. Reply by 01/15/2024.\n\nThank you.",
    "First paragraph.\n\n  Second paragraph, $5.  \n\n\nThird.",
    "One line only.",
])
def test_sections_match_the_document_exactly(text):
    text, sections = preprocess_document(text)
    for s in sections:
        assert text[s.start_idx:s.end_idx] == s.text
    assert "".join("".join(s.text for s in sections).split()) == "".join(text.split())  # nothing lost
    assert "<<" not in "".join(s.text for s in sections)


def test_text_before_the_first_number_is_kept():
    sections = split_into_sections("Read this first.\n1. Pay now.\n2. Reply.")
    assert [s.text for s in sections] == ["Read this first.", "1. Pay now.", "2. Reply."]


def test_long_documents_are_split_not_cut():
    text = "One two three. Four five six. " + "word " * 12 + "end. Seven eight."
    fits = lambda piece: len(piece.split()) <= 6
    pieces = split_to_fit(text, fits)
    assert " ".join(p for p, _ in pieces).split() == text.split()
    assert [ok for _, ok in pieces] == [True, False, True]
    assert all(fits(p) == ok for p, ok in pieces)


def test_pairs_too_long_for_the_model_are_skipped(tmp_path, capsys):
    path = tmp_path / "d.jsonl"
    rows = [{"source": "Pay €5.", "target": "Pay €5."}, {"source": "word " * 50, "target": "x"}]
    path.write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in rows), encoding="utf-8")
    data = SimplificationDataset(path, lambda text, **k: {"input_ids": text.split()}, max_length=10)
    assert len(data) == 1 and data.n_skipped == 1
    assert data.examples[0].source == "Pay €5."
    assert "Skipped 1 of 2" in capsys.readouterr().out
