-- Keep-awake check: Supabase's free plan pauses a project after about a week
-- with no activity. A Vercel cron job (api/keep-awake.js) calls this once a day,
-- which runs a real database query. It reads no tables and returns only the time.
create or replace function public.keep_awake()
returns timestamptz
language sql
stable
security invoker
set search_path = public
as $$ select now(); $$;

revoke all on function public.keep_awake() from public;
grant execute on function public.keep_awake() to anon, authenticated, service_role;

-- Let the REST API see the new function right away.
notify pgrst, 'reload schema';
