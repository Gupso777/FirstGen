#!/usr/bin/env python3
"""Fetch official admissions pages and print only lines about dates, deadlines,
fees, how to apply and requirements (with a little context).
Usage: python3 scripts/admissions/extract.py URL [URL ...]"""
import html, re, sys, subprocess
KEY = re.compile(
    r"(January|February|March|April|May|June|July|August|September|October|November|December|"
    r"\b(Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\.?)\s+\d{1,2}\b|\b\d{1,2}/\d{1,2}(/\d{2,4})?\b|"
    r"deadline|early action|early decision|regular decision|restrictive|priority|rolling|"
    r"common app|coalition|apply texas|cal state apply|uc application|application fee|fee waiver|"
    r"test[- ]optional|test[- ]free|test[- ]blind|sat|act\b|essay|personal statement|recommendation|"
    r"transcript|notification|decision release|deposit|candidate reply", re.I)
def text(url):
    try:
        raw = subprocess.run(["curl", "-sL", "-m", "25", "-A", "Mozilla/5.0 (compatible; FirstGenResearch/1.0)", url],
                             capture_output=True, timeout=40).stdout.decode("utf-8", "ignore")
    except Exception as e:
        return None, str(e)
    if url.lower().endswith(".pdf") or raw.startswith("%PDF"):
        return None, "pdf (open separately)"
    t = re.sub(r"(?is)<(script|style|noscript|svg|nav|footer|header)[^>]*>.*?</\1>", " ", raw)
    t = re.sub(r"(?s)<[^>]+>", "\n", t)
    lines = [re.sub(r"\s+", " ", html.unescape(l)).strip() for l in t.split("\n")]
    return [l for l in lines if l], None
for url in sys.argv[1:]:
    lines, err = text(url)
    print(f"\n===== {url}")
    if err or not lines:
        print("!! could not read:", err or "empty page"); continue
    keep = set()
    for i, l in enumerate(lines):
        if KEY.search(l) and len(l) < 400:
            keep.update(range(max(0, i - 1), min(len(lines), i + 2)))
    out, seen = [], set()
    for i in sorted(keep):
        l = lines[i][:240]
        # Only skip repeated long lines (menus, banners). Short repeats are often
        # table cells such as a date shared by two plans, so keep those.
        if len(l) < 40 or l not in seen:
            seen.add(l); out.append(l)
    print("\n".join(out[:90]) if out else "!! no deadline/fee lines found")
