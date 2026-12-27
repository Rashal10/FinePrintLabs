"""Loading note and summary pairs, and turning them into training examples."""

import logging
from typing import Optional, Tuple

import pandas as pd
from datasets import Dataset

from .preprocessing import ClinicalTextPreprocessor
from .prompts import encode_pair

logger = logging.getLogger(__name__)

# What the author of a discharge note wrote about the whole stay.
TARGET_SECTIONS = ["hospital course", "assessment and plan", "assessment", "discharge diagnosis", "discharge condition"]
MIN_NOTE, MIN_SUMMARY = 200, 50  # characters


def load_mimic_data(
    data_path: str,
    note_category: str = "Discharge summary",
    max_samples: Optional[int] = None,
    sample_frac: Optional[float] = None,
) -> pd.DataFrame:
    """Load MIMIC-III NOTEEVENTS data."""
    logger.info(f"Loading MIMIC-III data from {data_path}")
    
    columns_to_use = ["ROW_ID", "SUBJECT_ID", "HADM_ID", "CHARTDATE", "CATEGORY", "TEXT"]
    
    try:
        df = pd.read_csv(
            data_path,
            usecols=columns_to_use,
            dtype={"SUBJECT_ID": int, "HADM_ID": float, "TEXT": str},
            low_memory=False,
        )
    except Exception as e:
        logger.error(f"Error reading MIMIC data: {e}")
        raise
    
    logger.info(f"Loaded {len(df)} total notes")
    
    if note_category:
        df = df[df["CATEGORY"] == note_category].copy()
        logger.info(f"Filtered to {len(df)} {note_category} notes")
    
    df = df.dropna(subset=["TEXT"])
    
    if max_samples and len(df) > max_samples:
        df = df.sample(n=max_samples, random_state=42)
        logger.info(f"Sampled {max_samples} notes")
    elif sample_frac:
        df = df.sample(frac=sample_frac, random_state=42)
        logger.info(f"Sampled {len(df)} notes ({sample_frac*100:.1f}%)")
    
    return df


def create_summarization_pairs(df: pd.DataFrame, text_column: str = "TEXT") -> pd.DataFrame:
    """Use the author's own hospital course and diagnosis as the summary, and remove them from the note.

    Leaving them in would teach the model to copy.
    """
    preprocessor = ClinicalTextPreprocessor()
    rows = []
    for _, row in df.iterrows():
        note, summary = preprocessor.take_sections(str(row[text_column]), TARGET_SECTIONS)
        if len(note) > MIN_NOTE and len(summary) > MIN_SUMMARY:
            rows.append({"text": note, "summary": summary, "patient_id": row.get("SUBJECT_ID")})
    logger.info(f"Created {len(rows)} pairs from {len(df)} notes")
    if not rows:
        raise ValueError("No usable note and summary pairs were found.")
    return pd.DataFrame(rows)


def create_train_val_split(
    df: pd.DataFrame,
    train_ratio: float = 0.9,
    seed: int = 42,
) -> Tuple[pd.DataFrame, pd.DataFrame]:
    """Split by patient, so no patient (or repeated note) is in both sets."""
    groups = df["text"].astype(str)
    if "patient_id" in df:
        groups = df["patient_id"].astype("object").where(df["patient_id"].notna(), groups)
    unique = pd.Series(groups.unique()).sample(frac=1, random_state=seed)
    if len(unique) < 2:
        raise ValueError("Need notes from at least two patients to make a validation set.")
    n_train = min(max(1, int(len(unique) * train_ratio)), len(unique) - 1)
    in_train = groups.isin(set(unique.iloc[:n_train]))
    train_df, val_df = df[in_train].reset_index(drop=True), df[~in_train].reset_index(drop=True)
    logger.info(f"Split: {len(train_df)} train, {len(val_df)} validation, no shared patients")
    return train_df, val_df


def tokenize_pairs(df: pd.DataFrame, tokenizer, max_length: int) -> Dataset:
    """Training examples that fit in max_length. Notes are shortened if needed; summaries never are."""
    encoded = [encode_pair(tokenizer, t, s, max_length) for t, s in zip(df["text"], df["summary"])]
    kept = [e for e in encoded if e is not None]
    shortened = sum(e.pop("shortened") for e in kept)
    logger.info(f"{len(kept)} of {len(df)} examples ready. Notes shortened to fit {max_length} tokens: {shortened}. "
                f"Left out because the summary is too long: {len(df) - len(kept)}.")
    if not kept:
        raise ValueError(f"No example fits in {max_length} tokens. Raise --max_seq_length.")
    return Dataset.from_list(kept)


def create_sample_data(num_samples: int = 100) -> pd.DataFrame:
    """Create synthetic sample data for testing (NOT real clinical data)."""
    sample_notes = [
        {
            "text": """
            ADMISSION DATE: 2024-01-15
            DISCHARGE DATE: 2024-01-20
            
            CHIEF COMPLAINT: Chest pain and shortness of breath.
            
            HISTORY OF PRESENT ILLNESS:
            65-year-old male with history of hypertension and diabetes presents with 
            acute onset chest pain radiating to left arm, associated with diaphoresis 
            and shortness of breath. Pain started approximately 3 hours prior to arrival.
            
            PAST MEDICAL HISTORY:
            1. Hypertension - on lisinopril 10mg daily
            2. Type 2 Diabetes Mellitus - on metformin 1000mg BID
            3. Hyperlipidemia - on atorvastatin 40mg daily
            
            HOSPITAL COURSE:
            Patient was admitted to CCU for acute coronary syndrome. Initial troponin 
            elevated at 2.5. Started on heparin drip, aspirin, and clopidogrel. 
            Underwent cardiac catheterization on hospital day 2 which revealed 90% 
            stenosis of LAD. Successful PCI with drug-eluting stent placement.
            
            DISCHARGE MEDICATIONS:
            1. Aspirin 81mg daily
            2. Clopidogrel 75mg daily
            3. Atorvastatin 80mg daily
            4. Metoprolol succinate 50mg daily
            """,
            "summary": """
            Brief Hospital Course: 65-year-old male admitted for NSTEMI. Underwent 
            cardiac catheterization showing 90% LAD stenosis, treated with DES. 
            Uncomplicated post-procedure course.
            
            Discharge Diagnosis: Acute coronary syndrome, NSTEMI, single-vessel CAD.
            
            Discharge Condition: Stable, ambulating independently.
            """,
        },
        {
            "text": """
            ADMISSION DATE: 2024-02-01
            DISCHARGE DATE: 2024-02-05
            
            CHIEF COMPLAINT: Altered mental status and fever.
            
            HISTORY OF PRESENT ILLNESS:
            78-year-old female with history of Alzheimer's dementia, brought from 
            nursing home with fever to 102F, confusion worse than baseline, and 
            decreased oral intake for 2 days.
            
            PAST MEDICAL HISTORY:
            1. Alzheimer's dementia - moderate stage
            2. Hypertension
            3. Atrial fibrillation on warfarin
            
            HOSPITAL COURSE:
            CXR showed right lower lobe consolidation consistent with pneumonia.
            Started on ceftriaxone and azithromycin. Blood cultures negative. Sputum 
            culture grew Streptococcus pneumoniae. Mental status improved to baseline 
            by day 3. Completed 5 days of IV antibiotics.
            
            DISCHARGE DISPOSITION: Return to nursing facility.
            """,
            "summary": """
            Brief Hospital Course: 78-year-old female with dementia admitted for 
            community-acquired pneumonia (RLL) with altered mental status. Treated 
            with antibiotics, mental status returned to baseline.
            
            Discharge Diagnosis: Community-acquired pneumonia, Streptococcus pneumoniae.
            
            Discharge Condition: Stable at baseline mental status.
            """,
        },
    ]
    
    data = []
    for i in range(num_samples):
        data.append(sample_notes[i % len(sample_notes)].copy())
    
    return pd.DataFrame(data)


def load_asclepius_dataset(max_samples: Optional[int] = None, split: str = "train") -> pd.DataFrame:
    """Load the written summaries in Asclepius Synthetic Clinical Notes (no credentials needed, non-commercial licence)."""
    from datasets import load_dataset

    logger.info("Loading Asclepius dataset from Hugging Face...")
    dataset = load_dataset("starmpcc/Asclepius-Synthetic-Clinical-Notes", split=split)
    dataset = dataset.filter(lambda task: task == "Summarization", input_columns="task")
    if max_samples and len(dataset) > max_samples:
        dataset = dataset.shuffle(seed=42).select(range(max_samples))

    preprocessor = ClinicalTextPreprocessor()
    df = pd.DataFrame({
        "text": [preprocessor.preprocess(n) for n in dataset["note"]],
        "summary": [preprocessor.preprocess(a) for a in dataset["answer"]],
        "patient_id": list(dataset["patient_id"]),
    })
    df = df[(df["text"].str.len() > MIN_NOTE) & (df["summary"].str.len() > MIN_SUMMARY)].reset_index(drop=True)
    if df.empty:
        raise ValueError("No summarization examples were found in Asclepius.")
    logger.info(f"Loaded {len(df)} pairs from Asclepius")
    return df
