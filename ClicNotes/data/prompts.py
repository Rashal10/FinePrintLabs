"""Build prompts with the model's own chat template, and make long notes fit."""

from typing import Dict, List, Optional, Tuple

SYSTEM_PROMPT = """You are a medical professional assistant specialized in summarizing clinical documentation. Your task is to create concise, accurate, and structured summaries from clinical notes.

Guidelines:
- Extract key clinical information accurately
- Maintain medical terminology and abbreviations
- Structure the summary with clear sections
- Include: Chief Complaint, Brief History, Hospital Course, Diagnoses, and Disposition
- Be concise but complete
- Never fabricate medical information"""

USER_TEMPLATE = """Please summarize the following clinical note into a structured summary including the key clinical information:

### Clinical Note:
{note}

### Instructions:
Create a concise summary with the following sections where applicable:
1. Chief Complaint
2. Brief Hospital Course
3. Key Findings/Diagnoses
4. Discharge Condition
5. Follow-up Plan"""

SHORTENED = "\n[... part of the note left out ...]\n"


def _ids(tokenizer, text: str) -> List[int]:
    return tokenizer(text, add_special_tokens=False)["input_ids"]


def prompt_ids(tokenizer, note: str) -> List[int]:
    """The template already writes the start token, so the tokenizer must not add a second one."""
    text = tokenizer.apply_chat_template(
        [{"role": "system", "content": SYSTEM_PROMPT}, {"role": "user", "content": USER_TEMPLATE.format(note=note)}],
        tokenize=False,
        add_generation_prompt=True,
        enable_thinking=False,  # Qwen3 only; other templates ignore it
    )
    return _ids(tokenizer, text)


def fit_prompt(tokenizer, note: str, budget: int) -> Tuple[List[int], bool]:
    """Prompt ids within the budget, and whether the note was shortened.

    Only the note is shortened, never the instructions. The middle goes first, because
    discharge notes open with the complaint and close with the plan.
    """
    ids = prompt_ids(tokenizer, note)
    if len(ids) <= budget:
        return ids, False
    note_ids = _ids(tokenizer, note)
    keep = len(note_ids) - (len(ids) - budget) - len(_ids(tokenizer, SHORTENED))
    while keep > 0:
        head = tokenizer.decode(note_ids[: (keep + 1) // 2], skip_special_tokens=True)
        tail = tokenizer.decode(note_ids[len(note_ids) - keep // 2:], skip_special_tokens=True)
        ids = prompt_ids(tokenizer, head + SHORTENED + tail)
        if len(ids) <= budget:
            return ids, True
        keep -= max(1, len(ids) - budget)  # joining can change the count by a token or two
    raise ValueError(f"The instructions alone do not fit in {budget} tokens. Raise the maximum length.")


def encode_pair(tokenizer, note: str, summary: str, max_length: int) -> Optional[Dict]:
    """Token ids and labels for one training example. Only the summary and the stop token are learned.

    Returns None when the summary itself leaves no room for a note.
    """
    answer = _ids(tokenizer, summary.strip()) + [tokenizer.eos_token_id]
    try:
        prompt, shortened = fit_prompt(tokenizer, note, max_length - len(answer))
    except ValueError:
        return None
    return {"input_ids": prompt + answer, "labels": [-100] * len(prompt) + answer, "shortened": shortened}
