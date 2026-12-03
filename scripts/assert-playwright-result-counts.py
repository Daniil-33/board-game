#!/usr/bin/env python3
"""Fail CI when a filtered Playwright run silently skipped its expected test."""

import argparse
import json
import sys
from pathlib import Path


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("results", type=Path)
    parser.add_argument("--expected", type=int, required=True)
    parser.add_argument("--skipped", type=int, required=True)
    parser.add_argument("--unexpected", type=int, required=True)
    args = parser.parse_args()

    try:
        report = json.loads(args.results.read_text(encoding="utf-8"))
        stats = report["stats"]
        actual = {key: stats[key] for key in ("expected", "skipped", "unexpected")}
    except (OSError, json.JSONDecodeError, KeyError, TypeError) as error:
        print(f"invalid Playwright results file {args.results}: {error}", file=sys.stderr)
        return 2

    expected = {"expected": args.expected, "skipped": args.skipped, "unexpected": args.unexpected}
    if actual != expected:
        print(f"Playwright result counts mismatch: expected {expected}, got {actual}", file=sys.stderr)
        return 1
    print(f"Playwright result counts verified: {actual}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
