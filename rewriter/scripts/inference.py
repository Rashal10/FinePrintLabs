#!/usr/bin/env python
import argparse
from pathlib import Path

import torch

from rewriter.config import Config
from rewriter.model import SimplificationModel


def main():
    parser = argparse.ArgumentParser(description="Simplify bureaucratic documents")
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--input", "-i", type=str, help="path to a UTF-8 text file")
    source.add_argument("--text", "-t", type=str, help="the text itself")
    parser.add_argument("--output", "-o", type=str, default=None)
    parser.add_argument("--checkpoint", type=str, default=None)
    parser.add_argument("--config", type=str, default="configs/default.yaml")
    parser.add_argument("--check", action="store_true", help="list facts that changed or went missing")
    args = parser.parse_args()
    
    config = Config.from_yaml(args.config)
    
    print(f"Loading model: {config.model.name}")
    model = SimplificationModel(config)
    
    if args.checkpoint:
        checkpoint = torch.load(args.checkpoint, map_location="cpu", weights_only=True)
        model.load_state_dict(checkpoint["model_state"])
        print(f"Loaded checkpoint: {args.checkpoint}")
    
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model.to(device)
    model.eval()
    
    if args.text:
        text = args.text
    else:
        text = Path(args.input).read_text(encoding="utf-8")
    
    if args.check:
        output = format_report(model.simplify_and_check(text))
    else:
        output = model.simplify(text)
    
    if args.output:
        Path(args.output).write_text(output, encoding="utf-8")
        print(f"Saved to {args.output}")
    else:
        print(output)


def format_report(result: dict) -> str:
    report = result["report"]
    lines = [result["simplified"], "", "=" * 50, "FACT CHECK (FactLocker)", ""]
    for f in report.findings:
        if f.status != "kept":
            quote = " ".join((f.source or f.rewrite)["text"].split())
            lines.append(f"[{f.status}{', experimental' if f.experimental else ''}] {f.message} \"{quote}\"")
    lines.append(", ".join(f"{n} {name}" for name, n in report.counts.items() if n) or "No facts found to check.")
    return "\n".join(lines)


if __name__ == "__main__":
    main()
