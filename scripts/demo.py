#!/usr/bin/env python
"""Summarize one note with a trained model. Research only: use made-up notes.

    python scripts/demo.py --model_path outputs/final_model note.txt

Without a file, paste the note and end it with Ctrl+Z (Windows) or Ctrl+D.
"""

import argparse
import sys
from pathlib import Path

from dotenv import load_dotenv

sys.path.insert(0, str(Path(__file__).parent.parent))

from config.model_config import get_model_config
from inference.summarizer import ClinicalSummarizer


def parse_args():
    parser = argparse.ArgumentParser(description="Summarize one clinical note")
    parser.add_argument("note", type=argparse.FileType(encoding="utf-8"), nargs="?", default=sys.stdin)
    parser.add_argument("--model_path", required=True, help="Path to the fine-tuned model")
    parser.add_argument("--model_name", help="Base model it was trained from")
    parser.add_argument("--max_tokens", type=int, default=512)
    return parser.parse_args()


def main():
    load_dotenv()
    args = parse_args()
    note = args.note.read().strip()
    if not note:
        sys.exit("The note is empty.")
    config = get_model_config("default")
    config.model_name = args.model_name or config.model_name
    print(ClinicalSummarizer(args.model_path, config).summarize(note, args.max_tokens))


if __name__ == "__main__":
    main()
