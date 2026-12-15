#!/usr/bin/env python3
"""Merge a batch file of researched entries into src/data/admissions.json.
Usage: python3 scripts/admissions/merge.py batch.json
The batch file is a JSON object keyed by College Scorecard id, same format as
admissions.json. Existing entries with the same id are replaced."""
import json, os, sys

root = os.path.join(os.path.dirname(__file__), "..", "..")
path = os.path.join(root, "src/data/admissions.json")
data = json.load(open(path))
batch = json.load(open(sys.argv[1]))
data.update({str(k): v for k, v in batch.items()})
data = dict(sorted(data.items(), key=lambda kv: int(kv[0])))
with open(path, "w", encoding="utf-8") as f:
    # One school per line: compact, and diffs show exactly which schools changed.
    lines = [f"{json.dumps(k)}:{json.dumps(v, ensure_ascii=False, separators=(',', ':'))}" for k, v in data.items()]
    f.write("{\n" + ",\n".join(lines) + "\n}\n")
print(f"merged {len(batch)} entries; {len(data)} total")
