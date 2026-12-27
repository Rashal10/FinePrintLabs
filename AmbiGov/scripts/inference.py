#!/usr/bin/env python
import argparse
from pathlib import Path

import torch

from ambigov.config import Config
from ambigov.model import SimplificationModel


def main():
    parser = argparse.ArgumentParser(description="Simplify bureaucratic documents")
    parser.add_argument("--input", "-i", type=str, required=True)
    parser.add_argument("--output", "-o", type=str, default=None)
    parser.add_argument("--checkpoint", type=str, default=None)
    parser.add_argument("--config", type=str, default="configs/default.yaml")
    parser.add_argument("--show-preservation", action="store_true")
    args = parser.parse_args()
    
    config = Config.from_yaml(args.config) if Path(args.config).exists() else Config()
    
    print(f"Loading model: {config.model.name}")
    model = SimplificationModel(config)
    
    if args.checkpoint:
        checkpoint = torch.load(args.checkpoint, map_location="cpu", weights_only=True)
        model.load_state_dict(checkpoint["model_state"])
        print(f"Loaded checkpoint: {args.checkpoint}")
    
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model.to(device)
    model.eval()
    
    input_path = Path(args.input)
    if input_path.exists():
        text = input_path.read_text()
    else:
        text = args.input
    
    if args.show_preservation:
        result = model.simplify_with_preservation_check(text)
        output = format_preservation_report(result)
    else:
        output = model.simplify(text)
    
    if args.output:
        Path(args.output).write_text(output)
        print(f"Saved to {args.output}")
    else:
        print(output)


def format_preservation_report(result: dict) -> str:
    lines = [
        "=" * 50,
        "ORIGINAL:",
        result["original"],
        "",
        "=" * 50,
        "SIMPLIFIED:",
        result["simplified"],
        "",
        "=" * 50,
        f"PRESERVATION RATE: {result['preservation_rate']:.1%}",
        "",
        "PRESERVED:",
        f"  Dates: {', '.join(result['preserved']['dates']) or 'none'}",
        f"  Legal terms: {', '.join(result['preserved']['legal_terms']) or 'none'}",
        f"  Conditions: {', '.join(result['preserved']['conditions']) or 'none'}",
        "",
        "MISSING:",
        f"  Dates: {', '.join(result['missing']['dates']) or 'none'}",
        f"  Legal terms: {', '.join(result['missing']['legal_terms']) or 'none'}",
        f"  Conditions: {', '.join(result['missing']['conditions']) or 'none'}",
        "=" * 50,
    ]
    return "\n".join(lines)


if __name__ == "__main__":
    main()
