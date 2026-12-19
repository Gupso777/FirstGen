-- Decode a Letter: daily limit per student.
-- One row per student per day. Only the decode-letter Edge Function (service role)
-- writes it, through use_decode(); students can read their own rows.

create table if not exists public.decode_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default (now() at time zone 'utc')::date,
  count integer not null default 0 check (count >= 0),
  primary key (user_id, day)
);

alter table public.decode_usage enable row level security;

drop policy if exists "Read own decode usage" on public.decode_usage;
create policy "Read own decode usage" on public.decode_usage
  for select to authenticated using (user_id = auth.uid());

revoke all on public.decode_usage from anon;
revoke insert, update, delete, truncate, references, trigger on public.decode_usage from authenticated;
grant select on public.decode_usage to authenticated;

-- Uses one decode for a student if they are under their daily limit and the
-- whole app is under its daily safety cap. Returns how many they have used
-- today after this one, or -1 (student limit reached) / -2 (app cap reached).
create or replace function public.use_decode(p_user uuid, p_limit integer, p_total_limit integer)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  today date := (now() at time zone 'utc')::date;
  used integer;
begin
  -- One at a time, so two quick taps can't both slip under a limit.
  perform pg_advisory_xact_lock(hashtext('use_decode'));
  if (select coalesce(sum(count), 0) from decode_usage where day = today) >= p_total_limit then
    return -2;
  end if;
  insert into decode_usage (user_id, day, count) values (p_user, today, 1)
  on conflict (user_id, day) do update set count = decode_usage.count + 1
    where decode_usage.count < p_limit
  returning count into used;
  return coalesce(used, -1);
end;
$$;

-- Gives a decode back when the explanation couldn't be produced.
create or replace function public.refund_decode(p_user uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update decode_usage set count = greatest(count - 1, 0)
  where user_id = p_user and day = (now() at time zone 'utc')::date;
$$;

revoke all on function public.use_decode(uuid, integer, integer) from public, anon, authenticated;
revoke all on function public.refund_decode(uuid) from public, anon, authenticated;
grant execute on function public.use_decode(uuid, integer, integer) to service_role;
grant execute on function public.refund_decode(uuid) to service_role;
