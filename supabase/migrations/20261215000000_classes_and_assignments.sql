-- FirstGen: classes and homework tracker
-- Run this once in the Supabase dashboard (SQL Editor -> New query -> paste -> Run),
-- or with `supabase db push` if you use the Supabase CLI.
--
-- Every row belongs to one student. Row Level Security makes sure a student can
-- only ever see or change their own classes and assignments.
-- `source` + `external_id` are for the Canvas import later: re-syncing updates
-- the same row instead of adding a duplicate.

create extension if not exists pgcrypto;

-- ── Classes ─────────────────────────────────────────────────
create table if not exists public.classes (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 120),
  code          text check (char_length(code) <= 40),
  professor     text check (char_length(professor) <= 120),
  meeting_days  text[] not null default '{}'
                check (meeting_days <@ array['Mon','Tue','Wed','Thu','Fri','Sat','Sun']),
  start_time    time,
  end_time      time,
  color         text not null default '#E8593A' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  source        text not null default 'manual' check (source in ('manual', 'canvas')),
  external_id   text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (id, user_id),                     -- lets assignments point at (class, owner)
  unique (user_id, source, external_id)     -- one row per Canvas course per student
);

create index if not exists classes_user_id_idx on public.classes (user_id);

-- ── Assignments ─────────────────────────────────────────────
create table if not exists public.assignments (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  class_id      uuid not null,
  title         text not null check (char_length(title) between 1 and 200),
  due_at        timestamptz,
  notes         text check (char_length(notes) <= 4000),
  status        text not null default 'todo' check (status in ('todo', 'in_progress', 'done')),
  source        text not null default 'manual' check (source in ('manual', 'canvas')),
  external_id   text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  -- The class must belong to the same student; deleting a class deletes its assignments.
  foreign key (class_id, user_id) references public.classes (id, user_id) on delete cascade,
  unique (user_id, source, external_id)
);

create index if not exists assignments_user_due_idx on public.assignments (user_id, due_at);
create index if not exists assignments_class_id_idx on public.assignments (class_id);

-- ── Keep updated_at current ─────────────────────────────────
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists classes_set_updated_at on public.classes;
create trigger classes_set_updated_at before update on public.classes
  for each row execute function public.set_updated_at();

drop trigger if exists assignments_set_updated_at on public.assignments;
create trigger assignments_set_updated_at before update on public.assignments
  for each row execute function public.set_updated_at();

-- ── Row Level Security: only the owner, only when logged in ─
alter table public.classes enable row level security;
alter table public.assignments enable row level security;

revoke all on public.classes, public.assignments from anon;
grant select, insert, update, delete on public.classes, public.assignments to authenticated;

drop policy if exists "classes: owner can read"   on public.classes;
drop policy if exists "classes: owner can add"    on public.classes;
drop policy if exists "classes: owner can edit"   on public.classes;
drop policy if exists "classes: owner can delete" on public.classes;
create policy "classes: owner can read"   on public.classes for select to authenticated using ((select auth.uid()) = user_id);
create policy "classes: owner can add"    on public.classes for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "classes: owner can edit"   on public.classes for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "classes: owner can delete" on public.classes for delete to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "assignments: owner can read"   on public.assignments;
drop policy if exists "assignments: owner can add"    on public.assignments;
drop policy if exists "assignments: owner can edit"   on public.assignments;
drop policy if exists "assignments: owner can delete" on public.assignments;
create policy "assignments: owner can read"   on public.assignments for select to authenticated using ((select auth.uid()) = user_id);
create policy "assignments: owner can add"    on public.assignments for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "assignments: owner can edit"   on public.assignments for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "assignments: owner can delete" on public.assignments for delete to authenticated using ((select auth.uid()) = user_id);
