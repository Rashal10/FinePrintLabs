"""Masking, sections, splits, prompts and scores."""

import pandas as pd
import pytest
from datasets import Dataset

from data.dataset import (
    create_sample_data,
    create_summarization_pairs,
    create_train_val_split,
    load_asclepius_dataset,
    tokenize_pairs,
)
from data.preprocessing import ClinicalTextPreprocessor
from data.prompts import encode_pair, fit_prompt, prompt_ids
from evaluation.metrics import compute_meteor, compute_rouge

pre = ClinicalTextPreprocessor()


@pytest.mark.parametrize(
    "text, expected",
    [
        ("Seen 2024-01-15 and 1/5/24.", "Seen [DATE] and [DATE]."),
        ("Call 555-123-4567 or (555) 123-4567.", "Call [PHONE] or [PHONE]."),
        ("SSN 123-45-6789.", "SSN [SSN]."),
        ("MRN 1234567890.", "MRN [ID]."),
        ("[**Name 123**] seen.", "[REDACTED] seen."),
        (
            "BP 150/90, platelets 250000, INR 2.4, EF 50-55%, 1,000,000 units.",
            "BP 150/90, platelets 250000, INR 2.4, EF 50-55%, 1,000,000 units.",
        ),
    ],
)
def test_masking(text, expected):
    assert pre.preprocess(text) == expected


def test_headers_only_at_the_start_of_a_line():
    note = "Allergies: none\nBlood type: A\nSkin rash: absent\nPE: normal\nBRIEF HOSPITAL COURSE:\nDid well.\nUNKNOWN HEADER: text\nFollow-up: 2 weeks"
    assert [name for name, *_ in pre.split_sections(note)] == [
        "allergies",
        "physical examination",
        "hospital course",
        "unknown header",
        "follow-up",
    ]


def test_mimic_summary_is_not_left_in_the_note():
    note = (
        "Chief Complaint:\nChest pain.\n"
        + "History of Present Illness:\n"
        + "He felt pain for three hours. " * 10
        + "\nBrief Hospital Course:\nTreated with a stent and recovered without any trouble.\n"
        "Discharge Medications:\nAspirin 81mg daily.\nDischarge Diagnosis:\nNSTEMI."
    )
    pairs = create_summarization_pairs(pd.DataFrame({"TEXT": [note], "SUBJECT_ID": [7]}))
    text, summary = pairs.loc[0, "text"], pairs.loc[0, "summary"]
    assert "stent" in summary and "NSTEMI" in summary
    assert "stent" not in text and "NSTEMI" not in text
    assert "Chest pain" in text and "Aspirin 81mg" in text


def test_no_patient_is_in_both_sets():
    df = pd.DataFrame(
        {"text": [f"note {i}" for i in range(60)], "summary": "s", "patient_id": [i // 3 for i in range(60)]}
    )
    train, val = create_train_val_split(df)
    assert len(train) + len(val) == 60 and len(val)
    assert not set(train["patient_id"]) & set(val["patient_id"])


def test_repeated_notes_without_patient_ids_stay_together():
    train, val = create_train_val_split(create_sample_data(20))
    assert not set(train["text"]) & set(val["text"])
    with pytest.raises(ValueError, match="two patients"):
        create_train_val_split(create_sample_data(1))


def test_asclepius_uses_the_written_summaries(monkeypatch):
    rows = [
        {
            "patient_id": i,
            "note": f"Patient {i} " + "was seen. " * 40,
            "question": "q",
            "answer": f"Written answer {i} " + "with detail. " * 6,
            "task": "Summarization" if i % 4 == 0 else "Question Answering",
        }
        for i in range(20)
    ]
    monkeypatch.setattr("datasets.load_dataset", lambda *a, **k: Dataset.from_list(rows))
    df = load_asclepius_dataset(max_samples=4)
    assert len(df) == 4  # filtered first, then sampled
    assert all(s.startswith(f"Written answer {p} ") for s, p in zip(df["summary"], df["patient_id"]))
    assert all(p % 4 == 0 for p in df["patient_id"])


def test_asclepius_failure_is_not_hidden(monkeypatch):
    def fail(*args, **kwargs):
        raise ConnectionError("offline")

    monkeypatch.setattr("datasets.load_dataset", fail)
    with pytest.raises(ConnectionError):
        load_asclepius_dataset(max_samples=10)


def test_prompt_has_one_start_token(tokenizer):
    assert prompt_ids(tokenizer, "note").count(tokenizer.bos_token_id) == 1


def test_only_the_summary_and_stop_token_are_learned(tokenizer):
    row = encode_pair(tokenizer, "A note.", " The summary. ", 2000)
    learned = [i for i in row["labels"] if i != -100]
    assert tokenizer.decode(learned) == "The summary.<|end|>"
    assert row["input_ids"][-len(learned) :] == learned
    assert not row["shortened"]


def test_long_notes_are_shortened_in_the_middle(tokenizer):
    note = "FIRST. " + "filler é " * 500 + "LAST."
    full = len(prompt_ids(tokenizer, ""))
    ids, shortened = fit_prompt(tokenizer, note, full + 300)
    text = tokenizer.decode(ids)
    assert shortened and full + 250 < len(ids) <= full + 300
    assert "FIRST." in text and "LAST." in text and "left out" in text
    assert text.endswith("<|assistant|>") and "5. Follow-up Plan" in text


def test_summaries_are_never_cut(tokenizer, caplog):
    caplog.set_level("INFO")
    df = pd.DataFrame(
        {"text": ["short", "word " * 2000, "x"], "summary": ["ok", "fine", "far too long " * 300]}
    )
    data = tokenize_pairs(df, tokenizer, 1500)
    assert len(data) == 2
    assert all(len(row["input_ids"]) <= 1500 for row in data)
    assert all(row["labels"][-1] == tokenizer.eos_token_id for row in data)
    assert "Notes shortened to fit 1500 tokens: 1" in caplog.text and "summary is too long: 1" in caplog.text


def test_blank_outputs_score_zero(monkeypatch):
    monkeypatch.setattr("evaluation.metrics.ensure_nltk_data", lambda: None)
    monkeypatch.setattr("evaluation.metrics.word_tokenize", str.split)
    monkeypatch.setattr("evaluation.metrics.meteor_score", lambda refs, hyp: float(refs[0] == hyp))
    assert compute_rouge(["the dose is 5", ""], ["the dose is 5", "stable"])["rouge1_f1"] == pytest.approx(50)
    assert compute_meteor(["the dose is 5", " "], ["the dose is 5", "stable"])["meteor"] == pytest.approx(50)
    with pytest.raises(ValueError):
        compute_rouge(["one"], ["one", "two"])
