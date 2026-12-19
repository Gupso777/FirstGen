-- FirstGen Plus: who has a paid subscription.
-- Run this once in the Supabase dashboard (SQL Editor -> New query -> paste -> Run),
-- or with `supabase db push`.
--
-- Rows are written ONLY by the `stripe-webhook` Edge Function, which uses the
-- service-role key (that key skips RLS). Students can read their own row and
-- nothing else, and there are no insert/update/delete policies, so nobody can
-- give themselves Plus from the browser.

create table if not exists public.subscriptions (
  user_id                 uuid primary key references auth.users (id) on delete cascade,
  stripe_customer_id      text unique,
  stripe_subscription_id  text unique,
  status                  text not null default 'none',   -- Stripe status: active, trialing, past_due, canceled, ...
  price_id                text,
  current_period_end      timestamptz,
  cancel_at_period_end    boolean not null default false,
  updated_at              timestamptz not null default now()
);

alter table public.subscriptions enable row level security;

drop policy if exists "Read own subscription" on public.subscriptions;
create policy "Read own subscription"
  on public.subscriptions for select
  to authenticated
  using (user_id = auth.uid());

revoke all on public.subscriptions from anon;
revoke insert, update, delete, truncate, references, trigger on public.subscriptions from authenticated;
grant select on public.subscriptions to authenticated;
