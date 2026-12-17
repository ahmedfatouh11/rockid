# Account sync — local state now, activation needs later

Nothing here is deployed. This records what the local code already guarantees and
exactly what Ahmed/a backend step must approve before sync can turn on.

## Already implemented locally (muse/next-eng)

- Per-account partitioning on device: specimens, kit, chat thread and
  user-library entries are keyed by account id (`guest` when signed out).
  Guest data is claimed into the account on first sign-in (merge by id);
  sign-out or account switch hides the previous account's data.
- Sync-ready record shape: every specimen/entry carries `ownerId` and
  `updatedAt`; deletions leave tombstones (`{id, kind, ownerId, deletedAt}`,
  capped at 200 per partition) so a future sync can propagate deletes instead
  of resurrecting records. Export JSON v3 includes owner + tombstones.
- IndexedDB mirrors the current partition with owner-keyed rows
  (`<owner>:<id>`); localStorage remains the source of truth.
- Copy in the UI still says samples/notebook stay on this device. That remains
  true until sync is actually activated — do not change the copy early.

## Activation needs (owner: Ahmed, then eng)

1. **Approve the backend**: apply tables to the existing Supabase project
   (specimens, user_library, tombstones) with row-level security
   `owner_id = auth.uid()` on every operation; private storage bucket for
   sample photos with per-user paths. No service-role key in the client, ever.
2. **Auth settings**: allowlist the app URL as a redirect URL (password reset
   and confirmation links already send `redirect_to` back to the app), and
   decide SMTP vs the 2/hour built-in mailer after a real mailbox test.
3. **Conflict policy**: last-writer-wins by `updatedAt` per record, tombstones
   win over older edits; guest-claim upload happens once, with explicit
   consent copy ("upload your N samples to your account?").
4. **Privacy/consent copy** in Arabic + English before any upload: what leaves
   the device (records, thumbnails), what never does (Gemini key, chat unless
   separately consented), delete-account/delete-my-data path.
5. **Rate limits + abuse**: per-user row/photo caps; workspace moderation is a
   separate decision (docs/workspace-schema.sql).
6. **Client wiring** (eng, after 1–4): push/pull per partition on sign-in and
   on change, offline queue, sync status in Profile — behind a flag until the
   pilot verifies it.

Until then: no account data leaves the device except auth itself and the
optional Gemini calls the user configured.
