# Decode a Letter: setup

Decode a Letter explains a pasted college letter in plain words. The app sends the
letter to our `decode-letter` Edge Function, which checks the student's daily limit
and asks Claude (Anthropic's AI) for the explanation. The AI key stays on the server.

- Free accounts: 5 decodes a day. FirstGen Plus: 25 a day. Guests are asked to create a free account.
- Safety cap: 500 decodes a day for the whole app, so the AI bill can't run away.
- A decode that fails (AI error or refusal) doesn't count against the limit.

## 1. Get an AI key
1. Go to https://console.anthropic.com and sign in (or create an account).
2. Billing: add a payment method and some credit. Optionally set a monthly spend limit.
3. API keys → Create key. Name it "FirstGen decode". Copy it (it starts with `sk-ant-`).

## 2. Save it in Supabase (never in the app or the repo)
Supabase → project Firstgen → Edge Functions → Secrets → Add new secret:
- Name `ANTHROPIC_API_KEY`, value: the key from step 1.

Optional secrets to change the limits or the model:
`DECODE_FREE_PER_DAY` (default 5), `DECODE_PLUS_PER_DAY` (default 25),
`DECODE_APP_PER_DAY` (default 500), `DECODE_MODEL` (default `claude-opus-5-5`;
`claude-haiku-5-5` is much cheaper per letter).

## 3. Create the usage table
Run `supabase/migrations/20261219000000_decode_usage.sql` in the Supabase SQL Editor
(or `supabase db push`). It creates `decode_usage` with Row Level Security (students can
only read their own rows) and the `use_decode` / `refund_decode` functions, which only
the server can call.

## 4. Deploy the function
```bash
npx supabase functions deploy decode-letter --project-ref egrgfbqwnxmqlejmpgdp
```
It needs the student's login (JWT check stays on).

## Check it
Log in on the site, open Decode, paste a short letter, tap "Explain This to Me".
The line under the box shows how many decodes are left today.
