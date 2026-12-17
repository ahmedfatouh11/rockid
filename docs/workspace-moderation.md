# Workspace moderation policy (draft for Ahmed's approval)

Applies to Lithos discussion workspaces and classroom spaces when the
backend is activated (`docs/workspace-activation.md`). Until then,
workspaces are local to each device and this policy is the agreement a
pilot course adopts. Arabic summary first; English text is the reference.

## ملخص بالعربي

مساحات Lithos مغلقة افتراضيًا ولا يراها إلا أعضاؤها المعتمدون. الدكتور أو
المعيد مشرف المساحة: يقبل الأعضاء، يثبّت الإعلانات، يخفي أو يحذف المخالف،
ويراجع البلاغات. الاحترام واجب، ولا بيانات شخصية، وصور العينات فقط بموافقة
صاحبها، ولا ادعاءات علمية بلا مصدر أو حدود واضحة. البلاغ يصل للمشرف فقط،
ومن حق العضو الاعتراض عند مشرف المساحة. حذف الحساب أو البيانات حق لصاحبها.

## Principles

- **Closed by default.** A workspace is visible only to its approved
  members (enforced by RLS, not just hidden in the UI). Nothing is public,
  indexed, or shared outside the workspace by Lithos.
- **A named moderator per workspace.** The creating professor/TA moderates;
  they can appoint other TAs. No workspace activates without one.
- **Learning content is never locked by moderation.** Hiding a post never
  removes encyclopedia, identification, or learn access for anyone.

## Roles

- **Professor / TA (moderators):** approve/remove members, pin
  announcements, hide/remove posts and comments, resolve reports, create
  assignments, accept answers.
- **Student / member:** post, comment, report, submit assignments, accept
  an answer on their own question. Students can always create personal
  practice assignments locally; only mods create course assignments.
- Nobody can grant themselves a role; the last approved professor of a
  workspace cannot be demoted or removed (schema-enforced).

## Rules for members

1. Be respectful; critique specimens and reasoning, not people.
2. No personal data: no phone numbers, addresses, ID numbers, or photos of
   people. Specimen photos only with the owner's consent.
3. No precise locations of sensitive collecting sites; general locality is
   enough. Never collect from protected sites, and say so when relevant.
4. Scientific honesty: label estimates as estimates, cite sources for
   claims, and never present a photo identification as a lab result.
   Fossil and gemstone claims need specialist/lab confirmation.
5. No spam, advertising, or coursework dishonesty (posting exam answers
   during an exam, impersonation). Discussion of concepts is encouraged;
   the course's own academic rules also apply.
6. Safety: no instructions for dangerous tests beyond the app's guided,
   safety-first field tests.

## Reports and enforcement

- Any member can report a post; reports are visible only to moderators
  and the reporter. One report per member per post.
- Moderators act in proportion: hide first when harm is plausible, then
  review; remove, mute, or ban for repeated or serious violations.
  Proposed pilot target (Ahmed to confirm): review reports within two
  teaching days.
- Members can appeal to the workspace moderator; for a university pilot,
  the course professor is the final word inside their workspace.
- Moderation actions should be explainable in one sentence to the member
  affected. Silent punishment is not the culture we want.

## Privacy and data

- Workspace content belongs to its members and course. Lithos does not
  sell it, mine it for ads, or use it to train models without explicit,
  separate consent.
- Members can delete their own posts/comments and leave a workspace.
  Account/data deletion requests go to Ahmed (or the pilot's named owner)
  until a self-service deletion flow ships; deletion removes server rows,
  and local device data is deletable in-app (Privacy & my data).
- Student-safe mode (in-app) hides AI/external-sharing actions for
  classroom use; it is a teaching aid, not a substitute for supervision.

## Open decisions for Ahmed

- Report response-time commitment and who covers holidays.
- Whether a second moderator (co-professor) is required per workspace.
- Retention: archive or delete a course workspace at term end, and who
  decides. Default proposal: professor exports, then deletes.
- Public/community spaces for hobbyists: separate policy, later decision.
