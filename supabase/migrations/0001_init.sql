-- RockID: the two user tables, row-level security, and the update timestamp trigger.
-- Run this in the project's SQL editor. It is written to be run once; every statement is safe to re-run.
-- Nothing here trusts the client: a row is visible and writable only to the user it belongs to.

create table if not exists public.samples (
  id          text        not null,                 -- stable id the app generates, so an offline sample keeps its identity
  user_id     uuid        not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,                          -- soft delete: a row is never removed from the device's point of view
  data        jsonb       not null default '{}'::jsonb,
  primary key (user_id, id)
);

create table if not exists public.notebook (
  id          text        not null,                 -- "kit" or "userlib", the two things the notebook holds
  user_id     uuid        not null references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  data        jsonb       not null default '{}'::jsonb,
  primary key (user_id, id)
);

create index if not exists samples_user_idx  on public.samples  (user_id, updated_at desc);
create index if not exists notebook_user_idx on public.notebook (user_id, updated_at desc);

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists samples_touch  on public.samples;
drop trigger if exists notebook_touch on public.notebook;
create trigger samples_touch  before update on public.samples  for each row execute function public.touch_updated_at();
create trigger notebook_touch before update on public.notebook for each row execute function public.touch_updated_at();

-- RLS on both tables, no exceptions, and no permissive fallback policy.
alter table public.samples  enable row level security;
alter table public.notebook enable row level security;
alter table public.samples  force  row level security;
alter table public.notebook force  row level security;

-- a signed-in user reads and writes only rows whose user_id is their own id
drop policy if exists samples_select on public.samples;
drop policy if exists samples_insert on public.samples;
drop policy if exists samples_update on public.samples;
create policy samples_select on public.samples for select to authenticated using (user_id = (select auth.uid()));
create policy samples_insert on public.samples for insert to authenticated with check (user_id = (select auth.uid()));
create policy samples_update on public.samples for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- no delete policy on purpose: rows are soft-deleted with deleted_at, never removed

drop policy if exists notebook_select on public.notebook;
drop policy if exists notebook_insert on public.notebook;
drop policy if exists notebook_update on public.notebook;
create policy notebook_select on public.notebook for select to authenticated using (user_id = (select auth.uid()));
create policy notebook_insert on public.notebook for insert to authenticated with check (user_id = (select auth.uid()));
create policy notebook_update on public.notebook for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- the anonymous key gets nothing from these tables
revoke all on public.samples  from anon;
revoke all on public.notebook from anon;
grant select, insert, update on public.samples  to authenticated;
grant select, insert, update on public.notebook to authenticated;
