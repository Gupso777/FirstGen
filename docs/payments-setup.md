# Turning on FirstGen Plus payments ($3.99/month)

Payments run on **Stripe**. Students pay on Stripe's secure page (card, Apple Pay, Google Pay).
Stripe sends the money to **your bank account** automatically, usually 2 business days after each payment.
Stripe's fee is about 2.9% + 30¢ per payment, so you keep about **$3.57** of each $3.99.

Do it in **test mode** first (fake card `4242 4242 4242 4242`, any future date, any CVC), check it works, then repeat steps 2, 4 and 5 with live mode.

## 1. Create your Stripe account (where the money lands)
1. Sign up at https://dashboard.stripe.com/register.
2. Settings → Business details: your name, address, SSN or EIN (Stripe needs this by law to pay you).
3. Settings → **Bank accounts and currencies** → add the bank account the money should go to.
   Payouts happen automatically. You can see and change the schedule under Balance → Payouts.

## 2. Create the $3.99 product
Product catalog → **Add product** → Name: `FirstGen Plus` → Recurring → $3.99 USD → Monthly → Save.
Open the price and copy its **Price ID** (starts with `price_`).

## 3. Create the database table
Supabase dashboard → SQL Editor → New query → paste `supabase/migrations/20261216000000_subscriptions.sql` → Run.

## 4. Add the secret keys to Supabase (never put them in the app or in GitHub)
Supabase dashboard → Edge Functions → **Secrets** → add:

| Name | Value |
|---|---|
| `STRIPE_SECRET_KEY` | Stripe → Developers → API keys → Secret key (`sk_test_…`, later `sk_live_…`) |
| `STRIPE_PRICE_ID` | the `price_…` from step 2 |
| `SITE_URL` | `https://first-gen-sigma.vercel.app` |
| `STRIPE_WEBHOOK_SECRET` | from step 6 (`whsec_…`) |
| `TRIAL_DAYS` | optional, for example `7` for a 7-day free trial; leave it out for none |

## 5. Deploy the three functions
With the Supabase CLI (`npm i -g supabase`, then `supabase login`):
```bash
supabase functions deploy create-checkout --project-ref egrgfbqwnxmqlejmpgdp
supabase functions deploy billing-portal --project-ref egrgfbqwnxmqlejmpgdp
supabase functions deploy stripe-webhook --no-verify-jwt --project-ref egrgfbqwnxmqlejmpgdp
```
`--no-verify-jwt` is only for the webhook: Stripe has no Supabase login, and the function checks Stripe's signature instead.

## 6. Tell Stripe where to send updates
Stripe → Developers → **Webhooks** → Add endpoint:
- URL: `https://egrgfbqwnxmqlejmpgdp.supabase.co/functions/v1/stripe-webhook`
- Events: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`

Copy the endpoint's **Signing secret** (`whsec_…`) into the `STRIPE_WEBHOOK_SECRET` secret from step 4.

## 7. Let subscribers cancel by themselves
Stripe → Settings → Billing → **Customer portal** → turn on: cancel subscriptions (at end of period), update payment methods, invoice history. Save.

## 8. Test
Log in on the site → ⭐ Go Plus → Subscribe → pay with `4242 4242 4242 4242` → go back to the FirstGen tab. Classes and college deadlines unlock within a few seconds.

## Taking money out
It's automatic: Stripe pays your balance into the bank account from step 1. To see it: Stripe → Balance.
For instant payouts to a debit card (small fee): Balance → Payouts → Pay out now.
