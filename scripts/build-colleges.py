#!/usr/bin/env python3
"""Build src/data/colleges.json from the U.S. Department of Education's
College Scorecard "Most-Recent-Cohorts-Institution" file.

Refresh once a year:
  1. Download the latest Most-Recent-Cohorts-Institution_*.zip from
     https://collegescorecard.ed.gov/data/ and unzip it.
  2. python3 scripts/build-colleges.py path/to/Most-Recent-Cohorts-Institution.csv YYYY-MM
     (YYYY-MM = the release date shown on the data page, e.g. 2026-11)

Keeps every currently operating, degree-granting school (associate, bachelor's
or graduate degrees) in the 50 states, DC and U.S. territories. Certificate-only
schools (HIGHDEG 0/1) are left out.
"""
import csv, json, sys, os

def num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None

def pct(v):
    n = num(v)
    return None if n is None else round(n * 100)

def money(v):
    n = num(v)
    return None if n is None else int(round(n))

def url(v):
    v = (v or "").strip()
    if not v or v == "NA":
        return None
    v = v.replace(" ", "%20")
    if not v.lower().startswith(("http://", "https://")):
        v = "https://" + v
    return v

def rng(lo, hi):
    lo, hi = num(lo), num(hi)
    return [int(lo), int(hi)] if lo is not None and hi is not None else None

def sat_range(x):
    """Middle 50% SAT total (reading + math)."""
    parts = [num(x[k]) for k in ("SATVR25", "SATMT25", "SATVR75", "SATMT75")]
    if any(p is None for p in parts):
        return None
    return [int(parts[0] + parts[1]), int(parts[2] + parts[3])]

def main(src, released):
    rows = []
    with open(src, newline="", encoding="utf-8-sig") as f:
        for x in csv.DictReader(f):
            if x["CURROPER"] != "1" or x["HIGHDEG"] not in ("2", "3", "4"):
                continue
            ugds = num(x["UGDS"])
            if x["PREDDEG"] in ("1", "2") or x["HIGHDEG"] == "2":
                level = 2
            elif not ugds and x["HIGHDEG"] == "4":
                level = 0  # graduate school only
            else:
                level = 4
            grad = pct(x["C150_4"]) if level == 4 else pct(x["C150_L4"])
            if grad is None:
                grad = pct(x["C150_L4"]) if level == 4 else pct(x["C150_4"])
            net = money(x["NPT4_PUB"]) if x["CONTROL"] == "1" else money(x["NPT4_PRIV"])
            alias = (x["ALIAS"] or "").strip()
            flags = (1 if x["HBCU"] == "1" else 0) | (2 if x["DISTANCEONLY"] == "1" else 0)
            rows.append([
                int(x["UNITID"]),
                x["INSTNM"].strip(),
                "" if alias in ("", "NA") else alias[:120],
                x["CITY"].strip(),
                x["STABBR"].strip(),
                url(x["INSTURL"]),
                url(x["NPCURL"]),
                int(x["CONTROL"]),
                level,
                pct(x["ADM_RATE"]),
                int(ugds) if ugds else None,
                net,
                grad,
                pct(x["PCTPELL"]),
                flags,
                {"1": 1, "2": 0}.get(x["OPENADMP"]),           # open admission
                {"1": 1, "2": 2, "3": 3, "5": 5}.get(x["ADMCON7"]),  # SAT/ACT policy
                sat_range(x),
                rng(x["ACTCM25"], x["ACTCM75"]),
            ])
    rows.sort(key=lambda r: r[1].lower())
    out = {
        "source": "U.S. Department of Education, College Scorecard (Most-Recent-Cohorts-Institution)",
        "released": released,
        "fields": ["id", "name", "alias", "city", "state", "url", "netPriceUrl", "control",
                   "level", "admitRate", "undergrads", "netPrice", "gradRate", "pellRate", "flags",
                   "openAdmission", "testPolicy", "satRange", "actRange"],
        "notes": {
            "control": "1 public, 2 private nonprofit, 3 private for-profit",
            "level": "2 two-year, 4 four-year, 0 graduate only",
            "rates": "whole percents; null when not reported",
            "flags": "bit 1 HBCU, bit 2 online only",
            "openAdmission": "1 yes, 0 no, null not reported",
            "testPolicy": "SAT/ACT: 1 required, 2 recommended, 3 not used, 5 considered but not required",
            "satRange": "middle 50% SAT total (reading + math)",
            "actRange": "middle 50% ACT composite",
        },
        "rows": rows,
    }
    dest = os.path.join(os.path.dirname(__file__), "..", "src", "data", "colleges.json")
    with open(dest, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print(f"wrote {len(rows)} colleges to {os.path.normpath(dest)}")

if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(sys.argv[1], sys.argv[2])
