# College admissions research

`src/data/admissions.json` holds each college's own admission process and dates,
taken from the college's **official website only**. Nothing is guessed or copied
from third-party sites (Niche, College Board, prep blogs, etc.).

## Files
- `queue.json`: every college in `src/data/colleges.json`, in research order
  (selective schools first, largest first; then open-admission schools).
- `../../src/data/admissions.json`: researched entries, keyed by College Scorecard id.
- `../../scripts/admissions/next.py`: prints the next N un-researched schools.
- `../../scripts/admissions/extract.py`: fetches official pages and prints only the
  lines about deadlines, fees and requirements.
- `../../scripts/admissions/validate.py`: checks admissions.json before committing.

## Entry format
```json
"131520": {
  "term": "Fall 2027",                       // entry term the dates are for
  "checked": "2026-12-15",                   // date the official page was read
  "source": "https://admission.howard.edu/undergraduate/first-year",
  "apply": ["Common App"],                   // how to apply
  "fee": 45,                                 // first-year application fee in USD, null if not stated
  "feeWaiver": true,                         // fee waivers accepted (null if not stated)
  "rolling": false,                          // true = applications reviewed as they arrive
  "deadlines": [                             // first-year applicants, as stated
    { "label": "Early Action", "date": "2026-11-01" },
    { "label": "Regular Decision", "date": "2027-02-01" },
    { "label": "Enrollment deposit", "date": "2027-05-01" }
  ],
  "requirements": ["Official high school transcript", "SAT/ACT optional"],
  "notes": "EA decisions sent in late December."   // optional, short, plain language
}
```
Status-only entries are allowed when no dates are published:
`{"checked": "...", "source": "...", "status": "no-dates"}` (for example,
open admission with "apply before classes start"). Use `"status": "unreachable"`
when the official site can't be read, so the school can be retried later.

## Rules
- Official college domains only. If the page doesn't state it, leave it out.
- Dates as YYYY-MM-DD. Record the entry term the dates apply to.
- Re-check every entry each year (dates change); `checked` shows when.
