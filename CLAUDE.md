# FirstGen

A web app for first-generation college students. It covers scholarships, guides and tips (for example, ".edu email = free money"), and, as the next priority, class and homework tracking.

- Live: https://first-gen-sigma.vercel.app
- Repo: Gupso777/FirstGen
- Hosting: Vercel (project `first-gen`), which auto-deploys from `main`

## Stack

- Frontend: React 18 on Create React App (`react-scripts` 5), plain JavaScript, no router. Navigation is a `screen` state value in `src/App.js`.
- Styling: inline styles plus a CSS string inside `App.js` (Google Fonts: DM Sans, Playfair Display). No CSS framework.
- Layout: mobile-first. At 1024px and wider, a media query in the `App.js` CSS string turns the bottom tab bar into a left sidebar and widens the content (classes `fg-shell`, `fg-nav`, `fg-content`, ...). Inline styles win over CSS, so those rules use `!important`. `Tracker.js` uses the same breakpoint (`useWide`) to show both panels side by side. Check phone and laptop widths when you change layout.
- Backend: Supabase (auth, Postgres, and Edge Functions when needed). There is no `@supabase/supabase-js` dependency: the app calls the Supabase REST endpoints (`/auth/v1/...`, `/rest/v1/...`) directly with `fetch`, using the anon key and URL in `src/supabase.js`. New code should use the `db()` helper there; it throws `AuthExpiredError` on a 401.
- Tables used by the client: `saved_scholarships`, `quiz_answers`, `classes`, `assignments`, `subscriptions` and `decode_usage` (both read-only for students). `canvas_connections` is written only by the `canvas` Edge Function; students can see their own row but never its token columns.
- Subscription (FirstGen Plus, $3.99/month): Stripe Checkout and Customer Portal through the Edge Functions in `supabase/functions/` (`create-checkout`, `billing-portal`, `stripe-webhook`). Only the webhook writes `subscriptions`, using the service-role key on the server. Plus unlocks the Classes tracker and researched college deadlines; the Guide, scholarships, bookmarks and college costs stay free. Gate new paid features with `isPlus(plan)` from `src/Plus.js`. Setup steps: `docs/payments-setup.md`. Stripe keys live only in Supabase Edge Function secrets.
- Decode a Letter: the app calls the `decode-letter` Edge Function, which checks a daily limit (`decode_usage` table, `use_decode()`; free 5/day, Plus 25/day, app-wide cap) and calls Claude with `ANTHROPIC_API_KEY` from Edge Function secrets. Never call an AI API from the browser. Setup: `docs/decode-setup.md`.
- Canvas import: `src/Canvas.js` (the Connect Canvas card in the tracker) calls the `canvas` Edge Function, which checks the student's personal access token, stores it encrypted (AES-GCM, `CANVAS_TOKEN_KEY` secret) in `canvas_connections`, and copies active courses and assignments into `classes` and `assignments` with `source = 'canvas'`. Re-syncs never overwrite a student's class color or times or an assignment's status. Setup: `docs/canvas-setup.md`.
- Migrations live in `supabase/migrations/`. Run each new one in the Supabase SQL Editor (or `supabase db push`) before merging code that needs it.
- Deploy: Vercel
- Keep-awake: Supabase's free plan pauses after about a week of no activity. A Vercel cron job (`vercel.json`) calls `api/keep-awake.js` once a day, which runs `public.keep_awake()` (just `select now()`) with the anon key. If `CRON_SECRET` is set in Vercel, only Vercel's cron can call it. Moving to Supabase Pro makes this unnecessary.
- College data: U.S. Department of Education College Scorecard (`Most-Recent-Cohorts-Institution` file from https://collegescorecard.ed.gov/data/), filtered to operating, degree-granting schools. Refresh yearly with `python3 scripts/build-colleges.py <csv> <YYYY-MM>`. The JSON loads lazily as its own chunk. Deadlines come from `src/data/admissions.json` (researched from each school's own admissions site; see `research/admissions/README.md`) or, failing that, the curated `COLLEGES` list in `App.js` (matched by Scorecard `id`). Never invent deadlines, and never use third-party sites as a source. Add research with `scripts/admissions/next.py`, `merge.py` and `validate.py`.
- Phone app: an installable web app (PWA), not a store app. `public/manifest.json` and the icons make it installable, `public/service-worker.js` caches only this site's own files (never Supabase or API calls) so it opens offline, and `src/InstallPrompt.js` shows the "add to home screen" card. If you change caching, bump `CACHE` in the service worker.

### Layout

```
public/index.html   # HTML shell
public/manifest.json, public/service-worker.js, public/*.png  # installable app
src/index.js        # React entry: renders <App /> and <InstallPrompt />, registers the service worker
src/App.js          # most of the app: data, components, auth, screens
src/supabase.js     # Supabase URL, anon key and the db() REST helper
src/session.js      # keeps students logged in: saves the Supabase session on the device, renews it before it expires, syncs tabs, remembers student/parent mode
src/Tracker.js      # Classes & homework tracker (student mode, "classes" screen)
src/Canvas.js       # Connect Canvas card and sheets for the tracker (calls the canvas Edge Function)
src/Colleges.js     # College search + detail ("colleges" screen)
src/Plus.js         # FirstGen Plus: plan lookup, paywall card, upgrade/manage sheet
src/calendar.js     # builds .ics files for "Add to my calendar" (homework and college deadlines, with reminders)
public/checkout-done.html  # page Stripe returns to after checkout or the portal
api/keep-awake.js, vercel.json  # daily Vercel cron that keeps the free Supabase database from pausing
supabase/functions/  # Edge Functions: create-checkout, billing-portal, stripe-webhook, decode-letter, canvas (_shared/http.ts: CORS, login check)
docs/payments-setup.md  # how to connect Stripe and get paid
docs/decode-setup.md    # AI key, usage table and deploy steps for Decode a Letter
docs/canvas-setup.md    # encryption key, table and deploy steps for the Canvas import
src/data/colleges.json  # every degree-granting U.S. college, generated; don't edit by hand
scripts/build-colleges.py  # regenerates colleges.json from College Scorecard
src/data/admissions.json  # researched deadlines and how to apply, one school per line
scripts/admissions/, research/admissions/  # research queue, merge and validation tools
supabase/migrations/  # SQL for the database schema and RLS policies
src/InstallPrompt.js  # "Get the FirstGen app" card (Android install button, iPhone how-to)
```

## Commands

```bash
npm install
npm start        # local dev server (http://localhost:3000)
npm run build    # production build; must pass before any push
npm test         # Jest via react-scripts (no tests written yet)
```

There is no separate lint script. ESLint (`react-app` config) runs inside `npm start` and `npm run build`.

## What already works (don't break it)

- Supabase auth (sign up, log in, session persistence across reloads via `src/session.js`)
- Email links: "confirm your email" and "reset password" links log the student in (`takeEmailLink` in `src/session.js`); a reset link then asks for a new password. Signup and reset requests send `redirect_to` back to this site, so the site URL must be listed in Supabase → Authentication → URL Configuration.
- Scholarship bookmarks, saved per user, which work end to end
- The Guide section, including the ".edu Email = Free Money" tips

Before you change auth or bookmarks, read the existing code and confirm that both still work afterward.

## Roadmap (build in this order)

### 1. Done: manual class input and homework tracker
- A student adds their classes: name, code, professor, meeting days and times, color.
- A student adds assignments to a class: title, due date and time, notes, status (todo, in progress, done).
- A dashboard shows what's due today, this week, and what's overdue.
- All data lives in Supabase tables, scoped to the logged-in user.

### 2. Built: Canvas integration (see docs/canvas-setup.md)
- The student pastes a Canvas personal access token they generated themselves. This needs no IT or school approval.
- Canvas API calls must go through a Supabase Edge Function, never directly from the browser. That avoids CORS problems and keeps the token off the client.
- Store tokens encrypted. Never log them, never return them to the frontend, and let users disconnect and delete them.
- Import courses and assignments into the same tables as step 1, with a `source` column (manual | canvas) and an `external_id` so re-syncs update rows instead of duplicating them.
- Brightspace is lower priority because it's more locked down. Don't build for it yet.

### 3. Later (not now)
- Official LMS partnerships, push notifications, a native mobile app. Don't start on these unless asked.

## Rules

- Security: every new Supabase table gets Row Level Security policies limited to auth.uid(). No table ships without RLS.
- Secrets: never commit .env files, Supabase service-role keys, or Canvas tokens. Only the Supabase anon key and URL belong on the client.
- Database changes: write SQL migrations (or give the exact SQL to run in the Supabase dashboard). Don't change the schema silently.
- Users are students on phones: design mobile-first, keep the UI simple, and use plain language with no jargon.
- Small steps: one feature per branch or PR, and run npm run build before saying something is done.
- When unsure: ask before you delete data, change auth, or restructure folders.
