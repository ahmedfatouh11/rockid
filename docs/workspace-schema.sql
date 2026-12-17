-- Lithos discussion workspace: backend schema draft (NOT deployed).
-- Target: existing Supabase auth project. Ahmed must approve before applying.
-- Roles: professor / ta / student. Workspace-only visibility by default (RLS).
create table if not exists workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null, invite_code text unique not null,
  created_by uuid not null references auth.users(id), created_at timestamptz default now());
create table if not exists workspace_members (
  workspace_id uuid references workspaces(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  role text not null check (role in ('professor','ta','student')),
  status text not null default 'pending' check (status in ('pending','approved','removed','muted','banned')),
  primary key (workspace_id, user_id));
create table if not exists workspace_posts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  author_id uuid not null references auth.users(id),
  title text not null, body text not null, tags text[] default '{}',
  pinned boolean default false, hidden boolean default false,
  specimen_photo_path text, identification jsonb, enc_entry_id text,
  created_at timestamptz default now());
create table if not exists workspace_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references workspace_posts(id) on delete cascade,
  author_id uuid not null references auth.users(id),
  body text not null, accepted boolean default false, hidden boolean default false,
  created_at timestamptz default now());
create table if not exists workspace_reports (
  id uuid primary key default gen_random_uuid(),
  post_id uuid references workspace_posts(id) on delete cascade,
  reporter_id uuid not null references auth.users(id),
  reason text, created_at timestamptz default now());
alter table workspaces enable row level security;
alter table workspace_members enable row level security;
alter table workspace_posts enable row level security;
alter table workspace_comments enable row level security;
alter table workspace_reports enable row level security;
-- Helper: approved member check (security definer to avoid RLS recursion).
create or replace function is_ws_member(ws uuid) returns boolean
language sql security definer stable as $$
  select exists(select 1 from workspace_members
    where workspace_id = ws and user_id = auth.uid() and status = 'approved') $$;
create or replace function is_ws_mod(ws uuid) returns boolean
language sql security definer stable as $$
  select exists(select 1 from workspace_members
    where workspace_id = ws and user_id = auth.uid() and status = 'approved'
      and role in ('professor','ta')) $$;
create policy ws_read on workspaces for select using (is_ws_member(id));
create policy ws_create on workspaces for insert with check (created_by = auth.uid());
create policy mem_read on workspace_members for select using (is_ws_member(workspace_id) or user_id = auth.uid());
create policy mem_join on workspace_members for insert with check (user_id = auth.uid() and status = 'pending');
create policy mem_mod on workspace_members for update using (is_ws_mod(workspace_id));
create policy post_read on workspace_posts for select using (is_ws_member(workspace_id) and (not hidden or is_ws_mod(workspace_id)));
create policy post_write on workspace_posts for insert with check (is_ws_member(workspace_id) and author_id = auth.uid());
create policy post_mod on workspace_posts for update using (author_id = auth.uid() or is_ws_mod(workspace_id));
create policy post_del on workspace_posts for delete using (author_id = auth.uid() or is_ws_mod(workspace_id));
create policy com_read on workspace_comments for select using (
  exists(select 1 from workspace_posts p where p.id = post_id and is_ws_member(p.workspace_id)));
create policy com_write on workspace_comments for insert with check (author_id = auth.uid() and
  exists(select 1 from workspace_posts p where p.id = post_id and is_ws_member(p.workspace_id)));
create policy rep_write on workspace_reports for insert with check (reporter_id = auth.uid());
-- Photos: private storage bucket 'workspace-photos', path prefix = workspace_id,
-- policies mirroring is_ws_member on the first path segment. Rate limits and
-- notifications/realtime are phase 2 (edge function + triggers), not in this draft.
-- Rollback: drop tables in reverse order; no existing table is altered.
