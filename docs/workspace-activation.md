# Workspace backend activation — checklist, verification, rollback

Status: **not activated.** The frontend client (`app/features.js`,
`createWsClient`) is complete and mock-tested behind a config flag that
defaults to **off**; while off it makes no network calls and the workspace
stays local-first on each device. Activation is Ahmed's decision.

## What activation turns on

Cross-device discussion workspaces and classroom assignments: create a
course workspace, students join by invite code or QR, a professor/TA
approves members, posts/comments/reports/assignments sync through Supabase
REST with row-level security. Identification, the encyclopedia, learning,
labels and capture keep working with no account, online or offline.

## Preconditions (owner: Ahmed unless noted)

1. Approve `docs/workspace-schema.sql` (v2) and `docs/workspace-moderation.md`.
2. Decide who moderates the first pilot workspace(s) and who answers
   reports. No workspace goes live without a named moderator.
3. Decide the email/SMTP question in `docs/accounts.md` (built-in mailer is
   ~2 messages/hour project-wide; a pilot cohort needs real delivery for
   sign-up confirmation and password reset).
4. Confirm the pilot scope: one Egyptian-university course first, invite
   only, closed by default. Public/community spaces are a later decision.

## Activation steps

1. In the Supabase project (SQL editor or migration), apply
   `docs/workspace-schema.sql`. It creates only new tables/functions; no
   existing table is altered. Re-running it is safe (guards use
   `if not exists` / `drop policy if exists`).
2. Create the private storage bucket `workspace-photos` (not public) and add
   storage policies mirroring `is_ws_member` on the first path segment
   (`<workspace_id>/<file>`): select/insert for approved members, delete for
   owner or mod. Skip this step if photo attachments stay disabled.
3. Run the verification below with two real test accounts (professor +
   student) and one outsider account. All must pass before step 4.
4. Set the deployment config **before** `features.js` loads, in
   `app/index.html` (the one hook this feature needs outside
   `app/features.js`):

   ```html
   <script>window.LITHOS_WS_BACKEND = {
     enabled: true,
     url: "https://<project>.supabase.co",
     anonKey: "<publishable key>"
   };</script>
   ```

   The publishable/anon key is public by design; RLS is the guard. Never
   put a service-role key in the client.
5. Publish only on Ahmed's explicit approval (standing rule), then pilot
   with one course and watch report/approval queues daily for two weeks.

## Verification (must all pass with real accounts)

- Professor creates a workspace; creator is an approved member immediately
  and can read it. Invite code is server-generated and expires.
- Student joins by code → status `pending`; cannot read posts until a mod
  approves. Outsider with no code sees nothing (RLS), including via direct
  REST calls with the anon key.
- Nobody can self-join as professor; a TA cannot promote themselves or
  change their own status; the last approved professor cannot be demoted.
- Student post cannot be pinned or hidden by its author (insert check +
  guard trigger); mods can pin/hide. Hidden post and its comments are
  invisible to other students.
- Accepted answer changes only via `accept_comment` by post author or mod.
- A report is visible to mods and its reporter only; duplicate reports
  from the same user are rejected.
- Assignments: only mods create; submissions visible to the student and
  mods only.
- Signed-out and offline use of capture/encyclopedia/learn/labels still
  works; sync failures show an honest message and lose no local data.

## Rollback

1. **Instant, no data loss:** remove/blank `window.LITHOS_WS_BACKEND` (or set
   `enabled: false`) and republish. The app returns to local-first mode;
   server data remains untouched for later re-activation.
2. **Full removal:** export anything worth keeping (Supabase table export),
   then run the rollback SQL at the end of `docs/workspace-schema.sql`
   (drops the seven tables and helper functions; touches nothing else),
   and delete the `workspace-photos` bucket if created.
3. Tell pilot users before either step if they have coursework in flight;
   local device data and printable worksheets keep working throughout.

## Known gaps after activation (not blockers for a closed pilot)

- Notifications/realtime are not wired; sync is pull-on-open plus a manual
  Sync button. Push/email notifications need an edge function decision.
- Local-only posts made before activation are not auto-uploaded; merging
  them is a deliberate, user-confirmed import step still to build.
- Photo attachments need the bucket step above plus client upload wiring.
