#!/usr/bin/env python3
"""Write research/admissions/queue.json: selective schools first (largest first),
then the rest (largest first). Run after rebuilding src/data/colleges.json."""
import json, os
root = os.path.join(os.path.dirname(__file__), "..", "..")
d = json.load(open(os.path.join(root, "src/data/colleges.json")))
F = {k: i for i, k in enumerate(d["fields"])}
rows = d["rows"]
def key(r):
    open_adm = r[F["openAdmission"]]
    tier = 0 if open_adm == 0 else (2 if open_adm == 1 else 1)
    if r[F["level"]] == 0:
        tier = 3  # graduate-only schools last (no first-year admission)
    return (tier, -(r[F["undergrads"]] or 0))
q = [{"id": r[F["id"]], "name": r[F["name"]], "url": r[F["url"]], "state": r[F["state"]]} for r in sorted(rows, key=key)]
json.dump(q, open(os.path.join(root, "research/admissions/queue.json"), "w"), indent=0, ensure_ascii=False)
print(len(q), "schools queued")
