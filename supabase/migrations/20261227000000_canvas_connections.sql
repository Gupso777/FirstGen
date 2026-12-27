-- FirstGen: Canvas connection (one per student)
-- Run this once in the Supabase dashboard (SQL Editor -> New query -> paste -> Run),
-- or with `supabase db push`, BEFORE deploying the `canvas` Edge Function.
--
-- The student's Canvas access token is stored only in encrypted form
-- (AES-GCM, key in the CANVAS_TOKEN_KEY Edge Function secret). Only the
-- `canvas` Edge Function, using the service-role key, writes this table or
-- reads the encrypted token. Students can see that they are connected (school
-- address, last sync) and can delete their own row, but can never read the
-- token columns, not even their own.

create table if not exists public.canvas_connections (
  user_id           uuid primary key references auth.users (id) on delete cascade,
  canvas_url        text not null check (canvas_url ~ '^https://[a-z0-9.-]+$'),
  canvas_user_name  text check (char_length(canvas_user_name) <= 200),
  token_enc         text not null,   -- base64 AES-GCM ciphertext
  token_iv          text not null,   -- base64 12-byte nonce
  last_synced_at    timestamptz,
  last_sync_summary text check (char_length(last_sync_summary) <= 300),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

drop trigger if exists canvas_connections_set_updated_at on public.canvas_connections;
create trigger canvas_connections_set_updated_at before update on public.canvas_connections
  for each row execute function public.set_updated_at();

-- ── Row Level Security: only the owner, only when logged in ─
alter table public.canvas_connections enable row level security;

revoke all on public.canvas_connections from anon, authenticated;
-- Column-level grant: the token columns are left out on purpose.
grant select (user_id, canvas_url, canvas_user_name, last_synced_at, last_sync_summary, created_at)
  on public.canvas_connections to authenticated;
grant delete on public.canvas_connections to authenticated;

drop policy if exists "canvas: owner can read"   on public.canvas_connections;
drop policy if exists "canvas: owner can delete" on public.canvas_connections;
create policy "canvas: owner can read"   on public.canvas_connections for select to authenticated using ((select auth.uid()) = user_id);
create policy "canvas: owner can delete" on public.canvas_connections for delete to authenticated using ((select auth.uid()) = user_id);
-- No insert or update policy: only the Edge Function (service role) writes rows.
