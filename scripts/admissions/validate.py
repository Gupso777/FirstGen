#!/usr/bin/env python3
"""Validate src/data/admissions.json. Exit 1 on problems."""
import json, os, re, sys
from urllib.parse import urlparse
root = os.path.join(os.path.dirname(__file__), "..", "..")
cols = json.load(open(os.path.join(root, "src/data/colleges.json")))
F = {k: i for i, k in enumerate(cols["fields"])}
known = {str(r[F["id"]]): r for r in cols["rows"]}
adm = json.load(open(os.path.join(root, "src/data/admissions.json")))
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
THIRD = ("niche.", "collegeboard.", "commonapp.org", "usnews.", "princetonreview.", "collegevine.", "prepscholar.",
         "petersons.", "cappex.", "unigo.", "esslo.", "collegedata.", "wikipedia.", "reddit.")
errs = []
for k, e in adm.items():
    if k not in known: errs.append(f"{k}: not in colleges.json"); continue
    for f in ("checked", "source"):
        if not e.get(f): errs.append(f"{k}: missing {f}")
    if e.get("checked") and not DATE.match(e["checked"]): errs.append(f"{k}: bad checked date")
    host = urlparse(e.get("source", "")).netloc.lower()
    if any(t in host for t in THIRD): errs.append(f"{k}: source is not the college's own site ({host})")
    if e.get("status") in ("no-dates", "unreachable"): continue
    if not e.get("term"): errs.append(f"{k}: missing term")
    for d in e.get("deadlines", []):
        if not d.get("label") or not DATE.match(d.get("date", "")): errs.append(f"{k}: bad deadline {d}")
    if not e.get("deadlines") and not e.get("rolling"): errs.append(f"{k}: no deadlines and not rolling")
print(f"{len(adm)} entries, {len(errs)} problems")
print("\n".join(errs[:50]))
sys.exit(1 if errs else 0)
