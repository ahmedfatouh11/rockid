-- Lithos discussion workspace + classroom: backend schema v2 (NOT deployed).
-- Target: the existing Supabase auth project. Ahmed must approve before applying;
-- see docs/workspace-activation.md (checklist + rollback) and
-- docs/workspace-moderation.md (the policy this schema enforces).
--
-- Review fixes over v1 (each was a real hole or a dead end):
--  1. Joining was impossible: ws_read hid workspaces from non-members, so a
--     student with an invite code could not find the workspace_id to join.
--     -> join_workspace(code, role) security-definer RPC, pending approval.
--  2. Creating was a dead end: the creator had no member row and could not
--     read their own workspace. -> create_workspace(name, role) RPC inserts
--     workspace + approved creator membership atomically.
--  3. post_mod UPDATE let a student author pin/hide their own post and move
--     it to another workspace or author. -> insert check (pinned only for
--     mods, hidden=false) + guard trigger freezing workspace_id/author_id
--     and reserving pinned/hidden changes to mods.
--  4. mem_mod UPDATE had no WITH CHECK: a TA could promote themselves to
--     professor. -> WITH CHECK + guard trigger (no self role/status change;
--     last approved professor cannot be demoted or removed).
--  5. Comments on hidden posts were readable; accepted answers had no update
--     path. -> com_read mirrors post visibility; accept_comment RPC (post
--     author or mod) is the only way to change `accepted`.
--  6. Reports were write-only and duplicable. -> unique (post, reporter);
--     mods read/resolve, reporter reads their own.
--  7. Helper functions lacked search_path pinning, executable by anon.
--     -> set search_path; revoke from public/anon; grant authenticated.
--  8. No length/cardinality limits, indexes, or classroom tables.
--     -> checks, indexes, workspace_assignments + assignment_submissions.
-- Invite codes expire and are generated server-side; nobody self-joins as
-- professor (join allows student/ta, pending until a mod approves).

create extension if not exists pgcrypto;

create table if not exists workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  invite_code text unique not null check (char_length(invite_code) between 6 and 16),
  invite_expires_at timestamptz,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now());

create table if not exists workspace_members (
  workspace_id uuid not null references workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('professor','ta','student')),
  status text not null default 'pending'
    check (status in ('pending','approved','removed','muted','banned')),
  joined_at timestamptz not null default now(),
  primary key (workspace_id, user_id));

create table if not exists workspace_posts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  author_id uuid not null references auth.users(id),
  title text not null check (char_length(title) between 1 and 200),
  body text not null check (char_length(body) between 1 and 8000),
  tags text[] not null default '{}' check (cardinality(tags) <= 8),
  pinned boolean not null default false,
  hidden boolean not null default false,
  specimen_photo_path text,
  identification jsonb,
  enc_entry_id text check (enc_entry_id is null or char_length(enc_entry_id) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now());

create table if not exists workspace_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references workspace_posts(id) on delete cascade,
  author_id uuid not null references auth.users(id),
  body text not null check (char_length(body) between 1 and 4000),
  accepted boolean not null default false,
  hidden boolean not null default false,
  created_at timestamptz not null default now());

create table if not exists workspace_reports (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references workspace_posts(id) on delete cascade,
  reporter_id uuid not null references auth.users(id),
  reason text check (reason is null or char_length(reason) <= 500),
  status text not null default 'open' check (status in ('open','resolved','dismissed')),
  created_at timestamptz not null default now(),
  unique (post_id, reporter_id));

create table if not exists workspace_assignments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  title text not null check (char_length(title) between 1 and 200),
  instructions text not null default '' check (char_length(instructions) <= 4000),
  due date,
  type_ids text[] not null default '{}' check (cardinality(type_ids) <= 30),
  created_at timestamptz not null default now());

create table if not exists assignment_submissions (
  assignment_id uuid not null references workspace_assignments(id) on delete cascade,
  student_id uuid not null references auth.users(id) on delete cascade,
  done boolean not null default false,
  note text check (note is null or char_length(note) <= 2000),
  updated_at timestamptz not null default now(),
  primary key (assignment_id, student_id));

create index if not exists ws_posts_ws_idx
  on workspace_posts (workspace_id, pinned desc, created_at desc);
create index if not exists ws_comments_post_idx
  on workspace_comments (post_id, created_at);
create index if not exists ws_members_user_idx
  on workspace_members (user_id, status);
create index if not exists ws_reports_post_idx
  on workspace_reports (post_id, status);
create index if not exists ws_assignments_ws_idx
  on workspace_assignments (workspace_id, due);

alter table workspaces enable row level security;
alter table workspace_members enable row level security;
alter table workspace_posts enable row level security;
alter table workspace_comments enable row level security;
alter table workspace_reports enable row level security;
alter table workspace_assignments enable row level security;
alter table assignment_submissions enable row level security;

-- Helpers: security definer (avoids RLS recursion), pinned search_path.
create or replace function is_ws_member(ws uuid) returns boolean
language sql security definer stable set search_path = public, pg_temp as $$
  select exists(select 1 from workspace_members
    where workspace_id = ws and user_id = auth.uid() and status = 'approved') $$;
create or replace function is_ws_mod(ws uuid) returns boolean
language sql security definer stable set search_path = public, pg_temp as $$
  select exists(select 1 from workspace_members
    where workspace_id = ws and user_id = auth.uid() and status = 'approved'
      and role in ('professor','ta')) $$;
create or replace function ws_of_post(p uuid) returns uuid
language sql security definer stable set search_path = public, pg_temp as $$
  select workspace_id from workspace_posts where id = p $$;
revoke execute on function is_ws_member(uuid), is_ws_mod(uuid), ws_of_post(uuid)
  from public, anon;
grant execute on function is_ws_member(uuid), is_ws_mod(uuid), ws_of_post(uuid)
  to authenticated;

-- Creation and joining only through RPCs (no direct insert policies).
create or replace function create_workspace(p_name text, p_role text default 'professor')
returns workspaces
language plpgsql security definer set search_path = public, pg_temp as $$
declare ws workspaces;
begin
  if auth.uid() is null then raise exception 'sign-in required'; end if;
  if p_role not in ('professor','ta') then
    raise exception 'creator role must be professor or ta'; end if;
  insert into workspaces (name, invite_code, invite_expires_at, created_by)
  values (p_name,
          upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
          now() + interval '180 days', auth.uid())
  returning * into ws;
  insert into workspace_members (workspace_id, user_id, role, status)
  values (ws.id, auth.uid(), p_role, 'approved');
  return ws;
end $$;

create or replace function join_workspace(p_code text, p_role text default 'student')
returns table (workspace_id uuid, workspace_name text, member_status text)
language plpgsql security definer set search_path = public, pg_temp as $$
declare ws workspaces; st text;
begin
  if auth.uid() is null then raise exception 'sign-in required'; end if;
  if p_role not in ('student','ta') then
    raise exception 'join role must be student or ta'; end if;
  select * into ws from workspaces
   where invite_code = upper(trim(p_code))
     and (invite_expires_at is null or invite_expires_at > now());
  if not found then raise exception 'invite code not found or expired'; end if;
  insert into workspace_members (workspace_id, user_id, role, status)
  values (ws.id, auth.uid(), p_role, 'pending')
  on conflict (workspace_id, user_id) do nothing;
  select status into st from workspace_members
   where workspace_id = ws.id and user_id = auth.uid();
  return query select ws.id, ws.name, st;
end $$;

create or replace function accept_comment(p_post uuid, p_comment uuid)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare ws uuid; author uuid;
begin
  select workspace_id, author_id into ws, author
    from workspace_posts where id = p_post;
  if ws is null then raise exception 'post not found'; end if;
  if not (auth.uid() = author or is_ws_mod(ws)) then
    raise exception 'only the post author or a moderator can accept'; end if;
  perform set_config('lithos.accepting', '1', true);
  update workspace_comments set accepted = (id = p_comment)
   where post_id = p_post;
end $$;
revoke execute on function create_workspace(text, text),
  join_workspace(text, text), accept_comment(uuid, uuid) from public, anon;
grant execute on function create_workspace(text, text),
  join_workspace(text, text), accept_comment(uuid, uuid) to authenticated;

-- Guard triggers: RLS cannot compare OLD/NEW, so freeze sensitive columns here.
create or replace function ws_post_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.workspace_id <> old.workspace_id or new.author_id <> old.author_id then
    raise exception 'workspace_id and author_id are immutable'; end if;
  if (new.pinned <> old.pinned or new.hidden <> old.hidden)
     and not is_ws_mod(old.workspace_id) then
    raise exception 'only moderators can pin or hide'; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists ws_post_guard on workspace_posts;
create trigger ws_post_guard before update on workspace_posts
  for each row execute function ws_post_guard();

create or replace function ws_member_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.user_id = auth.uid()
     and (new.role <> old.role or new.status <> old.status) then
    raise exception 'you cannot change your own role or status'; end if;
  if old.role = 'professor' and old.status = 'approved'
     and (new.role <> 'professor' or new.status <> 'approved')
     and not exists (select 1 from workspace_members
       where workspace_id = old.workspace_id and user_id <> old.user_id
         and role = 'professor' and status = 'approved') then
    raise exception 'a workspace needs at least one approved professor'; end if;
  return new;
end $$;
drop trigger if exists ws_member_guard on workspace_members;
create trigger ws_member_guard before update on workspace_members
  for each row execute function ws_member_guard();

create or replace function ws_comment_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.post_id <> old.post_id or new.author_id <> old.author_id then
    raise exception 'post_id and author_id are immutable'; end if;
  if new.accepted <> old.accepted
     and coalesce(current_setting('lithos.accepting', true), '') <> '1' then
    raise exception 'accepted changes only via accept_comment'; end if;
  if new.hidden <> old.hidden and not is_ws_mod(ws_of_post(old.post_id)) then
    raise exception 'only moderators can hide comments'; end if;
  return new;
end $$;
drop trigger if exists ws_comment_guard on workspace_comments;
create trigger ws_comment_guard before update on workspace_comments
  for each row execute function ws_comment_guard();

-- Generous anti-spam ceiling; tune with the moderation policy, not silently.
create or replace function ws_post_rate() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if (select count(*) from workspace_posts
       where author_id = new.author_id
         and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'posting rate limit'; end if;
  return new;
end $$;
drop trigger if exists ws_post_rate on workspace_posts;
create trigger ws_post_rate before insert on workspace_posts
  for each row execute function ws_post_rate();

-- Policies. Workspace-only visibility by default; nothing is public.
drop policy if exists ws_read on workspaces;
create policy ws_read on workspaces for select using (is_ws_member(id));
drop policy if exists ws_update on workspaces;
create policy ws_update on workspaces for update
  using (is_ws_mod(id)) with check (is_ws_mod(id));
-- no direct insert/delete on workspaces: create_workspace RPC + admin rollback

drop policy if exists mem_read on workspace_members;
create policy mem_read on workspace_members for select
  using (is_ws_member(workspace_id) or user_id = auth.uid());
drop policy if exists mem_mod on workspace_members;
create policy mem_mod on workspace_members for update
  using (is_ws_mod(workspace_id)) with check (is_ws_mod(workspace_id));
drop policy if exists mem_leave on workspace_members;
create policy mem_leave on workspace_members for delete
  using (user_id = auth.uid() or is_ws_mod(workspace_id));
-- no direct insert: join_workspace RPC only

drop policy if exists post_read on workspace_posts;
create policy post_read on workspace_posts for select using (
  is_ws_member(workspace_id)
  and (not hidden or author_id = auth.uid() or is_ws_mod(workspace_id)));
drop policy if exists post_write on workspace_posts;
create policy post_write on workspace_posts for insert with check (
  is_ws_member(workspace_id) and author_id = auth.uid() and not hidden
  and (not pinned or is_ws_mod(workspace_id)));
drop policy if exists post_mod on workspace_posts;
create policy post_mod on workspace_posts for update
  using (author_id = auth.uid() or is_ws_mod(workspace_id))
  with check (author_id = auth.uid() or is_ws_mod(workspace_id));
drop policy if exists post_del on workspace_posts;
create policy post_del on workspace_posts for delete
  using (author_id = auth.uid() or is_ws_mod(workspace_id));

drop policy if exists com_read on workspace_comments;
create policy com_read on workspace_comments for select using (
  exists (select 1 from workspace_posts p where p.id = post_id
    and is_ws_member(p.workspace_id)
    and (not p.hidden or p.author_id = auth.uid() or is_ws_mod(p.workspace_id)))
  and (not hidden or author_id = auth.uid()
       or is_ws_mod(ws_of_post(post_id))));
drop policy if exists com_write on workspace_comments;
create policy com_write on workspace_comments for insert with check (
  author_id = auth.uid() and not hidden and not accepted
  and exists (select 1 from workspace_posts p where p.id = post_id
    and is_ws_member(p.workspace_id) and not p.hidden));
drop policy if exists com_mod on workspace_comments;
create policy com_mod on workspace_comments for update
  using (author_id = auth.uid() or is_ws_mod(ws_of_post(post_id)))
  with check (author_id = auth.uid() or is_ws_mod(ws_of_post(post_id)));
drop policy if exists com_del on workspace_comments;
create policy com_del on workspace_comments for delete
  using (author_id = auth.uid() or is_ws_mod(ws_of_post(post_id)));

drop policy if exists rep_write on workspace_reports;
create policy rep_write on workspace_reports for insert with check (
  reporter_id = auth.uid() and is_ws_member(ws_of_post(post_id)));
drop policy if exists rep_read on workspace_reports;
create policy rep_read on workspace_reports for select using (
  reporter_id = auth.uid() or is_ws_mod(ws_of_post(post_id)));
drop policy if exists rep_mod on workspace_reports;
create policy rep_mod on workspace_reports for update
  using (is_ws_mod(ws_of_post(post_id)))
  with check (is_ws_mod(ws_of_post(post_id)));

drop policy if exists asg_read on workspace_assignments;
create policy asg_read on workspace_assignments for select
  using (is_ws_member(workspace_id));
drop policy if exists asg_write on workspace_assignments;
create policy asg_write on workspace_assignments for insert with check (
  is_ws_mod(workspace_id) and created_by = auth.uid());
drop policy if exists asg_mod on workspace_assignments;
create policy asg_mod on workspace_assignments for update
  using (is_ws_mod(workspace_id)) with check (is_ws_mod(workspace_id));
drop policy if exists asg_del on workspace_assignments;
create policy asg_del on workspace_assignments for delete
  using (is_ws_mod(workspace_id));

drop policy if exists sub_read on assignment_submissions;
create policy sub_read on assignment_submissions for select using (
  student_id = auth.uid()
  or exists (select 1 from workspace_assignments a
    where a.id = assignment_id and is_ws_mod(a.workspace_id)));
drop policy if exists sub_write on assignment_submissions;
create policy sub_write on assignment_submissions for insert with check (
  student_id = auth.uid()
  and exists (select 1 from workspace_assignments a
    where a.id = assignment_id and is_ws_member(a.workspace_id)));
drop policy if exists sub_update on assignment_submissions;
create policy sub_update on assignment_submissions for update
  using (student_id = auth.uid()) with check (student_id = auth.uid());

-- Photos: private storage bucket 'workspace-photos' is an activation step
-- (docs/workspace-activation.md), path prefix = workspace_id, policies
-- mirroring is_ws_member on the first path segment. Not created here so this
-- file stays safe to review and re-run against a project without the bucket.
--
-- Rollback (admin, after exporting anything worth keeping):
--   drop table if exists assignment_submissions, workspace_assignments,
--     workspace_reports, workspace_comments, workspace_posts,
--     workspace_members, workspaces cascade;
--   drop function if exists accept_comment(uuid, uuid),
--     join_workspace(text, text), create_workspace(text, text),
--     ws_of_post(uuid), is_ws_mod(uuid), is_ws_member(uuid),
--     ws_post_guard(), ws_member_guard(), ws_comment_guard(), ws_post_rate();
-- No pre-existing table is altered by this file.
