#!/usr/bin/env python
"""Interactive demo for testing clinical summarization."""

import os
import sys
import argparse
from pathlib import Path
from dotenv import load_dotenv
import logging

sys.path.insert(0, str(Path(__file__).parent.parent))

from inference.summarizer import ClinicalSummarizer

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


EXAMPLE_NOTES = [
    """
    ADMISSION DATE: 2024-01-15
    DISCHARGE DATE: 2024-01-20
    
    CHIEF COMPLAINT: Chest pain and shortness of breath
    
    HISTORY OF PRESENT ILLNESS:
    65-year-old male with history of hypertension, diabetes mellitus type 2, 
    and hyperlipidemia presents with acute onset chest pain radiating to the 
    left arm, associated with diaphoresis and shortness of breath. Pain started 
    approximately 3 hours prior to arrival. Patient denies nausea, vomiting, 
    or syncope. He has been compliant with his home medications.
    
    PAST MEDICAL HISTORY:
    1. Hypertension - on lisinopril 10mg daily
    2. Type 2 Diabetes Mellitus - on metformin 1000mg BID
    3. Hyperlipidemia - on atorvastatin 40mg daily
    4. Former smoker - quit 10 years ago
    
    PHYSICAL EXAMINATION:
    Vitals: BP 150/90, HR 88, RR 18, O2 sat 96% on room air, Temp 98.6F
    General: Anxious, diaphoretic male in mild distress
    Cardiovascular: Regular rate and rhythm, no murmurs, rubs or gallops
    Respiratory: Clear to auscultation bilaterally, no wheezes
    Abdomen: Soft, non-tender, non-distended
    
    LABORATORY DATA:
    Troponin I: 2.5 ng/mL (elevated)
    BNP: 450 pg/mL
    CBC: WNL
    BMP: Creatinine 1.1, Glucose 165
    
    HOSPITAL COURSE:
    Patient was admitted to the CCU for acute coronary syndrome with NSTEMI. 
    He was started on heparin drip, aspirin, and clopidogrel loading dose. 
    Underwent cardiac catheterization on hospital day 2 which revealed 90% 
    stenosis of the LAD. Successful PCI was performed with drug-eluting stent 
    placement. Post-procedure course was uncomplicated. Patient remained 
    hemodynamically stable. Echocardiogram showed EF of 50% with mild 
    hypokinesis of the anterior wall.
    
    DISCHARGE MEDICATIONS:
    1. Aspirin 81mg daily
    2. Clopidogrel 75mg daily - do not stop without consulting cardiologist
    3. Atorvastatin 80mg daily (increased from 40mg)
    4. Metoprolol succinate 50mg daily
    5. Lisinopril 20mg daily (increased from 10mg)
    6. Metformin 1000mg BID
    
    DISCHARGE CONDITION: Stable, ambulating independently
    
    DISCHARGE INSTRUCTIONS:
    - Follow up with cardiology in 2 weeks
    - Continue dual antiplatelet therapy as prescribed
    - Cardiac rehabilitation referral placed
    - Low sodium, heart-healthy diet
    - Blood pressure and glucose monitoring at home
    """,
    """
    ADMISSION DATE: 2024-02-01
    DISCHARGE DATE: 2024-02-05
    
    CHIEF COMPLAINT: Altered mental status and fever
    
    HISTORY OF PRESENT ILLNESS:
    78-year-old female with history of Alzheimer's dementia (moderate stage), 
    atrial fibrillation on warfarin, hypertension, and hypothyroidism. She was 
    brought from her nursing facility with fever to 102°F, increased confusion 
    above baseline, and decreased oral intake for the past 2 days. Staff also 
    reports productive cough and increased work of breathing.
    
    PAST MEDICAL HISTORY:
    1. Alzheimer's dementia - moderate stage, baseline MMSE 18/30
    2. Atrial fibrillation - on warfarin, target INR 2-3
    3. Hypertension
    4. Hypothyroidism
    5. Osteoarthritis
    
    PHYSICAL EXAMINATION:
    Vitals: T 102.2°F, BP 100/60, HR 110 irregularly irregular, RR 24, O2 92% RA
    General: Elderly female, confused, oriented to person only
    HEENT: Dry mucous membranes
    Cardiovascular: Irregularly irregular, tachycardic
    Respiratory: Rhonchi and crackles at right lower lung base
    Neuro: Alert but disoriented, no focal deficits
    
    LABORATORY/IMAGING:
    WBC: 15.2 (elevated)
    Procalcitonin: 2.5 (elevated)
    Urinalysis: Negative
    Chest X-ray: Right lower lobe consolidation
    Blood cultures: Pending (later negative)
    Sputum culture: Streptococcus pneumoniae
    INR: 2.4 (therapeutic)
    
    HOSPITAL COURSE:
    Patient was admitted with community-acquired pneumonia with sepsis. 
    Started on ceftriaxone and azithromycin per CAP guidelines. She received 
    IV fluid resuscitation for hypotension which improved. Blood cultures 
    remained negative. Sputum culture grew Streptococcus pneumoniae sensitive 
    to ceftriaxone. Mental status gradually improved to her baseline by 
    hospital day 3. She completed 5 days of IV antibiotics and was transitioned 
    to oral amoxicillin-clavulanate to complete a total 7-day course. Warfarin 
    was held initially and restarted on day 3 with therapeutic INR achieved.
    
    DISCHARGE MEDICATIONS:
    1. Amoxicillin-clavulanate 875mg BID x 2 days (to complete 7-day course)
    2. Warfarin - resume home dose, INR check in 3 days
    3. Continue all other home medications
    
    DISCHARGE DISPOSITION: Return to nursing facility
    
    DISCHARGE INSTRUCTIONS:
    - Complete antibiotic course as prescribed
    - INR check at nursing facility in 3 days
    - Return precautions for fever, worsening confusion, or respiratory distress
    - Follow up with PCP in 1-2 weeks
    """,
]


def parse_args():
    parser = argparse.ArgumentParser(description="Interactive demo for clinical summarization")
    
    parser.add_argument("--model_path", type=str, required=True,
                        help="Path to the fine-tuned model")
    parser.add_argument("--hf_token", type=str, default=None,
                        help="HuggingFace token")
    parser.add_argument("--max_tokens", type=int, default=512,
                        help="Maximum tokens to generate")
    parser.add_argument("--temperature", type=float, default=0.7,
                        help="Sampling temperature")
    
    return parser.parse_args()


def run_interactive(summarizer, args):
    print("\n" + "=" * 60)
    print("INTERACTIVE MODE")
    print("=" * 60)
    print("Commands: 'example 1', 'example 2', 'quit', 'help'")
    print("=" * 60 + "\n")
    
    while True:
        try:
            user_input = input("\nEnter clinical note (or command):\n> ").strip()
            
            if not user_input:
                continue
            
            if user_input.lower() in ["quit", "exit", "q"]:
                print("Goodbye!")
                break
            
            if user_input.lower() == "help":
                print("Commands: 'example 1', 'example 2', 'quit'")
                continue
            
            if user_input.lower() == "example 1":
                clinical_note = EXAMPLE_NOTES[0]
                print("\n[Using Example 1: Chest Pain / NSTEMI]")
            elif user_input.lower() == "example 2":
                clinical_note = EXAMPLE_NOTES[1]
                print("\n[Using Example 2: Pneumonia / Altered Mental Status]")
            else:
                clinical_note = user_input
            
            print("\nGenerating summary...")
            summary = summarizer.summarize(
                clinical_note,
                max_new_tokens=args.max_tokens,
                temperature=args.temperature,
            )
            
            print("\n" + "-" * 40)
            print("GENERATED SUMMARY:")
            print("-" * 40)
            print(summary)
            print("-" * 40)
            
        except KeyboardInterrupt:
            print("\n\nInterrupted. Goodbye!")
            break
        except Exception as e:
            print(f"\nError: {e}")
            continue


def run_examples(summarizer, args):
    print("\n" + "=" * 60)
    print("RUNNING EXAMPLE SUMMARIES")
    print("=" * 60)
    
    for i, note in enumerate(EXAMPLE_NOTES, 1):
        print(f"\n{'=' * 60}")
        print(f"EXAMPLE {i}")
        print("=" * 60)
        
        print("\nCLINICAL NOTE (truncated):")
        print("-" * 40)
        print(note[:500] + "..." if len(note) > 500 else note)
        print("-" * 40)
        
        print("\nGenerating summary...")
        summary = summarizer.summarize(
            note,
            max_new_tokens=args.max_tokens,
            temperature=args.temperature,
        )
        
        print("\nGENERATED SUMMARY:")
        print("-" * 40)
        print(summary)
        print("-" * 40)


def main():
    load_dotenv()
    args = parse_args()
    
    print("=" * 60)
    print("Clinical Notes Summarizer - Demo")
    print("=" * 60)
    
    hf_token = args.hf_token or os.getenv("HF_TOKEN")
    
    print(f"\nLoading model from: {args.model_path}")
    summarizer = ClinicalSummarizer(model_path=args.model_path, hf_token=hf_token)
    summarizer.load()
    print("Model loaded successfully!")
    
    print("\nSelect mode:")
    print("1. Run example summaries")
    print("2. Interactive mode")
    
    choice = input("Enter choice (1 or 2): ").strip()
    
    if choice == "1":
        run_examples(summarizer, args)
    else:
        run_interactive(summarizer, args)


if __name__ == "__main__":
    main()
