"""Prompt templates for LLaMA 3 Instruct fine-tuning."""

SYSTEM_PROMPT = """You are a medical professional assistant specialized in summarizing clinical documentation. Your task is to create concise, accurate, and structured summaries from clinical notes.

Guidelines:
- Extract key clinical information accurately
- Maintain medical terminology and abbreviations
- Structure the summary with clear sections
- Include: Chief Complaint, Brief History, Hospital Course, Diagnoses, and Disposition
- Be concise but complete
- Never fabricate medical information"""


def format_prompt(clinical_note: str, summary: str = None, include_response: bool = True) -> str:
    """Format clinical note as LLaMA 3 Instruct prompt."""
    prompt = f"""<|begin_of_text|><|start_header_id|>system<|end_header_id|>

{SYSTEM_PROMPT}<|eot_id|><|start_header_id|>user<|end_header_id|>

Please summarize the following clinical note into a structured summary including the key clinical information:

### Clinical Note:
{clinical_note}

### Instructions:
Create a concise summary with the following sections where applicable:
1. Chief Complaint
2. Brief Hospital Course  
3. Key Findings/Diagnoses
4. Discharge Condition
5. Follow-up Plan<|eot_id|><|start_header_id|>assistant<|end_header_id|>

"""
    
    if include_response and summary:
        prompt += f"{summary}<|eot_id|>"
    
    return prompt


def format_prompt_simple(clinical_note: str, summary: str = None) -> str:
    """Simple prompt format (non-chat style)."""
    prompt = f"""### Instruction:
Summarize the following clinical note into a concise, structured summary.

### Clinical Note:
{clinical_note}

### Summary:
"""
    if summary:
        prompt += summary
    return prompt


def format_inference_prompt(clinical_note: str) -> str:
    """Format prompt for inference (no summary included)."""
    return format_prompt(clinical_note, summary=None, include_response=False)


EXAMPLE_PROMPTS = {
    "discharge_summary": {
        "note": """
        65-year-old male with history of HTN, DM2, and HLD presenting with 
        chest pain x 3 hours. Troponin elevated at 2.5. Underwent cardiac 
        catheterization showing 90% LAD stenosis, s/p DES. Post-procedure 
        course uncomplicated. Discharge on DAPT, high-intensity statin, 
        beta-blocker. Follow-up cardiology in 2 weeks.
        """,
        "expected_summary": """
        **Chief Complaint:** Chest pain
        
        **Brief Hospital Course:** 65M with HTN, DM2, HLD admitted for 
        NSTEMI (troponin 2.5). Cardiac catheterization revealed 90% LAD 
        stenosis, treated with DES placement. Uncomplicated recovery.
        
        **Diagnoses:** NSTEMI, single-vessel CAD
        
        **Discharge Condition:** Stable
        
        **Follow-up:** Cardiology in 2 weeks. Continue DAPT.
        """,
    },
}
