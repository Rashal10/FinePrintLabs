"""MIMIC-III and Asclepius dataset loading for clinical summarization."""

import pandas as pd
import numpy as np
from pathlib import Path
from typing import Optional, Tuple, List, Dict, Any
from torch.utils.data import Dataset
from datasets import Dataset as HFDataset, DatasetDict
import logging

from .preprocessing import ClinicalTextPreprocessor
from .prompts import format_prompt

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class MIMICDataset(Dataset):
    """PyTorch Dataset for MIMIC-III clinical notes."""
    
    def __init__(
        self,
        data: pd.DataFrame,
        tokenizer,
        max_length: int = 1024,
        text_column: str = "text",
        summary_column: str = "summary",
    ):
        self.data = data.reset_index(drop=True)
        self.tokenizer = tokenizer
        self.max_length = max_length
        self.text_column = text_column
        self.summary_column = summary_column
        self.preprocessor = ClinicalTextPreprocessor()
    
    def __len__(self) -> int:
        return len(self.data)
    
    def __getitem__(self, idx: int) -> Dict[str, Any]:
        row = self.data.iloc[idx]
        
        clinical_note = self.preprocessor.preprocess(row[self.text_column])
        summary = row[self.summary_column]
        formatted_text = format_prompt(clinical_note, summary)
        
        encodings = self.tokenizer(
            formatted_text,
            truncation=True,
            max_length=self.max_length,
            padding="max_length",
            return_tensors="pt",
        )
        
        # -100 is ignored by the cross-entropy loss, so padding isn't trained on
        labels = encodings["input_ids"].masked_fill(encodings["attention_mask"] == 0, -100)
        
        return {
            "input_ids": encodings["input_ids"].squeeze(),
            "attention_mask": encodings["attention_mask"].squeeze(),
            "labels": labels.squeeze(),
        }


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
    """Create source-target pairs for summarization."""
    preprocessor = ClinicalTextPreprocessor()
    processed_data = []
    
    for idx, row in df.iterrows():
        note_text = row[text_column]
        
        if pd.isna(note_text) or len(str(note_text).strip()) < 100:
            continue
        
        sections = preprocessor.extract_sections(note_text)
        
        summary_parts = []
        summary_sections = [
            "brief hospital course", "hospital course",
            "assessment and plan", "assessment",
            "discharge diagnosis", "discharge condition",
        ]
        
        for section in summary_sections:
            if section in sections and sections[section]:
                content = sections[section][:500]
                summary_parts.append(f"{section.title()}: {content}")
        
        if not summary_parts:
            summary_parts.append(preprocessor.preprocess(note_text)[:500])
        
        summary = "\n\n".join(summary_parts)
        source_text = preprocessor.preprocess(note_text)
        
        if len(source_text) > 200 and len(summary) > 50:
            processed_data.append({
                "text": source_text,
                "summary": summary,
                "subject_id": row.get("SUBJECT_ID"),
                "hadm_id": row.get("HADM_ID"),
            })
    
    logger.info(f"Created {len(processed_data)} summarization pairs")
    return pd.DataFrame(processed_data)


def create_train_val_split(
    df: pd.DataFrame,
    train_ratio: float = 0.9,
    seed: int = 42,
) -> Tuple[pd.DataFrame, pd.DataFrame]:
    """Split data into train/validation sets."""
    df = df.sample(frac=1, random_state=seed).reset_index(drop=True)
    split_idx = int(len(df) * train_ratio)
    train_df = df.iloc[:split_idx]
    val_df = df.iloc[split_idx:]
    logger.info(f"Split: {len(train_df)} train, {len(val_df)} validation")
    return train_df, val_df


def create_hf_dataset(
    train_df: pd.DataFrame,
    val_df: pd.DataFrame,
    tokenizer,
    max_length: int = 1024,
) -> DatasetDict:
    """Create Hugging Face DatasetDict from DataFrames."""
    def format_and_tokenize(examples):
        texts = []
        for text, summary in zip(examples["text"], examples["summary"]):
            texts.append(format_prompt(text, summary))
        return tokenizer(texts, truncation=True, max_length=max_length, padding=False)
    
    train_dataset = HFDataset.from_pandas(train_df[["text", "summary"]])
    val_dataset = HFDataset.from_pandas(val_df[["text", "summary"]])
    
    train_dataset = train_dataset.map(format_and_tokenize, batched=True, remove_columns=["text", "summary"])
    val_dataset = val_dataset.map(format_and_tokenize, batched=True, remove_columns=["text", "summary"])
    
    return DatasetDict({"train": train_dataset, "validation": val_dataset})


def create_sample_data(num_samples: int = 100) -> pd.DataFrame:
    """Create synthetic sample data for testing (NOT real clinical data)."""
    np.random.seed(42)
    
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
    """Load Asclepius Synthetic Clinical Notes from Hugging Face (no credentials needed)."""
    from datasets import load_dataset
    
    logger.info("Loading Asclepius dataset from Hugging Face...")
    
    try:
        dataset = load_dataset("starmpcc/Asclepius-Synthetic-Clinical-Notes", split=split)
        logger.info(f"Loaded {len(dataset)} samples")
        
        if max_samples and len(dataset) > max_samples:
            dataset = dataset.shuffle(seed=42).select(range(max_samples))
            logger.info(f"Sampled {max_samples} notes")
        
        df = dataset.to_pandas()
        preprocessor = ClinicalTextPreprocessor()
        processed_data = []
        
        for idx, row in df.iterrows():
            # Find the note text column
            if "note" in df.columns:
                note_text = row["note"]
            elif "text" in df.columns:
                note_text = row["text"]
            elif "clinical_note" in df.columns:
                note_text = row["clinical_note"]
            else:
                note_text = str(row.iloc[0])
            
            if pd.isna(note_text) or len(str(note_text).strip()) < 100:
                continue
            
            clean_note = preprocessor.preprocess(str(note_text))
            sections = preprocessor.extract_sections(str(note_text))
            
            summary_parts = []
            priority_sections = ["assessment and plan", "assessment", "hospital course", "brief hospital course"]
            
            for section in priority_sections:
                if section in sections and sections[section]:
                    summary_parts.append(f"{section.title()}: {sections[section][:400]}")
                    if len(summary_parts) >= 3:
                        break
            
            if not summary_parts:
                sentences = clean_note.split('.')[:5]
                summary_parts.append('. '.join(sentences) + '.')
            
            summary = "\n\n".join(summary_parts)
            
            if len(clean_note) > 200 and len(summary) > 50:
                processed_data.append({"text": clean_note, "summary": summary[:1000]})
        
        logger.info(f"Processed {len(processed_data)} pairs from Asclepius")
        return pd.DataFrame(processed_data)
        
    except Exception as e:
        logger.error(f"Error loading Asclepius: {e}")
        raise
