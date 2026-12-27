"""Command line: factlocker check original.txt rewrite.txt"""

import argparse
import json
import sys
from pathlib import Path

from . import insights
from .compare import check

_MARKS = {"changed": "CHANGED", "missing": "MISSING", "added": "ADDED", "unverified": "NOT VERIFIED", "kept": "kept"}


def _read(path: str) -> str:
    return sys.stdin.read() if path == "-" else Path(path).read_text(encoding="utf-8")


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(prog="factlocker", description="Check whether a rewrite kept the facts of the original.")
    sub = parser.add_subparsers(dest="command", required=True)
    one = sub.add_parser("check", help="compare a rewrite with its original; exit code 1 if a problem is found")
    one.add_argument("source")
    one.add_argument("rewrite")
    two = sub.add_parser("changes", help="compare two versions of a document")
    two.add_argument("old")
    two.add_argument("new")
    for name, text in (("actions", "list duties and deadlines"), ("traps", "list wording to watch out for")):
        sub.add_parser(name, help=text).add_argument("document")
    for command in sub.choices.values():
        command.add_argument("--json", action="store_true")
    args = parser.parse_args(argv)
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")

    if args.command == "check":
        report = check(_read(args.source), _read(args.rewrite))
        if args.json:
            print(json.dumps(report.to_dict(), indent=2, ensure_ascii=False))
        else:
            for f in report.findings:
                if f.status != "kept":
                    note = " (experimental check)" if f.experimental else ""
                    print(f"{_MARKS[f.status]:13}{f.message}{note}")
                    print(f"{'':13}\"{' '.join((f.source or f.rewrite)['text'].split())}\"")
            print(f"{report.verdict}: " + ", ".join(f"{n} {name}" for name, n in report.counts.items() if n))
        return 1 if report.problems else 0

    if args.command == "changes":
        result = insights.compare_versions(_read(args.old), _read(args.new))
    elif args.command == "actions":
        result = insights.action_card(_read(args.document))
    else:
        result = insights.traps(_read(args.document))
    print(json.dumps(result, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
