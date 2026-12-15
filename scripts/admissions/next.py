#!/usr/bin/env python3
"""Print the next N schools in the queue that have no admissions entry yet.
Usage: python3 scripts/admissions/next.py [N] [--retry-unreachable]"""
import json, os, sys
from urllib.parse import urlparse
root = os.path.join(os.path.dirname(__file__), "..", "..")
q = json.load(open(os.path.join(root, "research/admissions/queue.json")))
p = os.path.join(root, "src/data/admissions.json")
done = json.load(open(p)) if os.path.exists(p) else {}
retry = "--retry-unreachable" in sys.argv
n = int(next((a for a in sys.argv[1:] if a.isdigit()), 10))
todo = [s for s in q if str(s["id"]) not in done or (retry and done[str(s["id"])].get("status") == "unreachable")]
print(f"# {len(done)} researched, {len(todo)} to go")
for s in todo[:n]:
    print(f'{s["id"]}\t{s["name"]}\t{s["state"]}\t{urlparse(s["url"] or "").netloc}')
