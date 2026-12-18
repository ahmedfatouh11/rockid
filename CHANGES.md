# Lithos / rockid — local changes summary

**Baseline preserved:** commit `6547d8b` (version 3.7, versionCode 19), recorded in
`BACKUP-REFERENCE.md`. **Rollback:** `git checkout 6547d8b` in `~/workspace/rockid/work`
(or reset the branch to it). Nothing was pushed, published, or deployed; the GitHub
repo and site are untouched. All work is local on branch
`muse/design-ux-accuracy-review`, one local commit on top of the baseline (see `git log`).

**Audience:** Egyptian universities first (students, professors, TAs; Arabic academic
terminology with English equivalents; lab/field practicals; low-end Android, weak
networks, offline), but not university-only: the core app stays welcoming to the
general public, hobbyists/collectors, and professionals, with no account required
for identification or the encyclopedia. No university partnership or endorsement
is claimed anywhere.

**Accuracy standard:** Ahmed asked for 100% information accuracy. That is treated
as a strict standard to approach, not a claim: no "100% accurate" marketing was
added, no facts/formulas/citations were fabricated, and uncertainty, alternatives,
sources, and field/lab confirmation remain visible in the UX.

---

## Phase 1 — done now, with tests/measurements

### Bugs found and fixed
1. **`app/sw.js` contained unresolved git merge-conflict markers** (`<<<<<<< HEAD`
   … `>>>>>>> d78e622f`) — a JavaScript syntax error, so the app service worker
   could not install at all (offline/PWA broken). Markers removed; offline page
   made bilingual; cache/build stamps bumped (`b-muse-20261218`).
2. **First-run language stranded non-Arabic users:** landing chose English only
   for `en*` browsers and the app always opened Arabic, with the language switch
   missing from the header (dead `#langbtn` code/CSS, never rendered). Now:
   saved choice wins; Arabic anywhere in the browser language list opens Arabic
   (Arabic readers' phones often report English first); everyone else opens
   English. Visible `EN / عربي` switch added to app header and landing top bar,
   persisted and shared between landing and app.
3. **Chat persistence never worked:** `signedIn()` read `rockid.session.v1`,
   a key nothing writes (auth uses `rockid.auth.v1`), so signed-in chat history
   was never saved and the footer always said "temporary". Fixed to read the
   real auth session; footer now matches reality. Guest chat stays ephemeral.
4. **"I don't know" ended identification:** `rockSkip` declined immediately
   instead of asking the next question. Now it moves to the next splitting
   question and only declines when none is left. Skipping the confirmation
   question now marks the answer "not confirmed yet" instead of presenting it
   as confirmed. Undo (back to previous question) added.
5. **Answer screen could claim "0 questions confirmed it"** and showed a single
   name with no alternatives/disclaimer/save. Now: honest provenance line for
   0/1/2/3+ questions and skipped confirmation, tappable close alternatives,
   estimate disclaimer, save card, share card, PDF report, compare, correct.
6. **Model-load failure was a dead end** and poisoned retry (cached failed
   promise). Now: retry button (photo kept), and `rock.js` clears the cached
   load promise on failure so retry can actually reload.
7. **Library search desync:** typing re-rendered only the list, leaving the
   previous article and hiding the no-match panel. Search now re-renders list
   and article together (focus/caret preserved), with result count (live
   region), clear button, labelled search field, and a real empty state.
8. **CSS syntax error** in `.composer` (nested rule with declarations after it).
9. **Zoom disabled** (`user-scalable=no` + iOS gesture blocking) — removed;
   WCAG 1.4.4 and low-vision field use.
10. **Chat suggestion chips always sent Arabic**, even in English UI. Fixed.
11. Duplicate `<h1>` (shell brand + screen heading), `aria-current="false"` on
    inactive tabs, region selects with identical labels — fixed.
12. Privacy copy contradicted reality ("never uploaded anywhere" vs optional
    Gemini/account sync/model download). Settings + About + landing rewritten
    accurately: on-device by default; Gemini only with your key; account syncs
    samples/notebook only; one-time ~25 MB model download named before capture.

### Identification accuracy
- **No labelled benchmark ships in the repo:** `test/local-img/` (the nine
  labelled photos) is gitignored and absent, so a real before/after top-1/top-3
  measurement was impossible in this pass. Historical frozen numbers
  (FROZEN.md: 2/9 top-1, 5/9 top-3, 7 right / 1 wrong / 1 declined after the
  loop; 52.6% top-1 grouped split) are unchanged claims, not re-measured.
- **Crop plan made explicit and honest:** `cropPlan()` generated 11 crops and
  the runtime sliced the first 9, giving an asymmetric set (lower 0.6 corners
  missing) that contradicts its own comment. The plan now returns exactly the
  nine measured crops, in order, with the asymmetry documented as the measured
  configuration. The crop set itself was **not** changed: changing model input
  without the nine photos to re-benchmark would be guessing.
- **Narrowing-question selection fixed and measured by simulation:**
  the old rule picked the *lowest*-entropy split (most predictable answer —
  the opposite of narrowing) using raw logits as probability masses (logits
  can be negative) and ignored already-asked questions. New rule: smallest
  expected number of candidates remaining, softmax weights, `any`/missing
  candidates counted in every branch, asked questions excluded, field-cheap
  tests win ties. Simulation on the real `props.json` (4,000 random 6-candidate
  pools containing the truth, truthful/noisy answers; `test/identify.test.js`):

  | answer noise | old: right/wrong/declined, avg questions | new: right/wrong/declined, avg questions |
  |---|---|---|
  | 0% | 3756 / 0 / 244, 2.77 | 3760 / 0 / 240, **1.88** |
  | 15% | 2401 / 1042 / 557, 2.53 | **2791 / 836 / 373, 1.85** |
  | 30% | 1366 / 1830 / 804, 2.27 | **1980 / 1520 / 500, 1.79** |

  This is a logic simulation, not field-photo accuracy; it shows fewer
  questions and more correct settlements under answer noise.
- **Photo-quality guidance (advisory, never blocking):** dark / blown-out /
  flat-blurred frames are detected on the downscaled copy
  (`imageQuality()` in `identify.js`, unit-tested on synthetic frames) and the
  result screen explains the retake that would help. Thresholds are
  conservative and uncalibrated — flagged as such in code.
- Max-logit crop aggregation and family scoring were left as measured
  (frozen candidate); robust aggregation is roadmap, gated on labelled data.

### Review findings incorporated after independent read-only reviews
Three independent reviews (design/UX, functional, accuracy) plus an
encyclopedia audit were run against the baseline; confirmed findings fixed
in this pass include, beyond the list above: service-worker precache now
includes every boot script (`identify.js`, `rock.js`, `auth.js`, `bg.js`,
`ui.js`, `mineral_index.json`); Identify magnet/heft questions were always
hidden (`m.magnetic`/`m.heft` vs real `m.mag`/`heftOf`) — fixed; search
haystack now always includes aliases; opening a filtered-out mineral clears
the search; description ignore-chips can be re-enabled; Gemini key can now
be cleared from Settings; password-recovery errors no longer report success;
auth refresh cannot resurrect a signed-out session; corrupt/legacy specimen
records are normalised on restore; photo selection token assigned at pick
time with error handling and capped segmentation; `markNames` guarded for
engines without regex lookbehind; account-sync copy corrected — samples and
notebook are device-local today and the UI now says so.
Encyclopedia generator fixes (source in `build/enc_site.py`/`enc_en.py`,
pages regenerated locally, 120 files with small diffs): 190 broken English
gallery images fixed (path depth), `ignimbrite`/`volcanic_ash` restored to
the rocks list (volcanic class), English `coal` article restored (was
misclassified, losing sources/sections), 5 English pages regained their
USGS sources, fracture labels restored for 5 minerals. Broken internal
encyclopedia links after regeneration: **0**.
Known remaining issues (documented, not hidden): history/back is not a true
route stack; account sync/partitioning not implemented; password-reset
return-token handling missing; update flow has competing mechanisms;
IndexedDB seeding is largely unused by search; notebook records don't store
type id; Gemini `enough`/`note` not surfaced; confirmation question is
weakly discriminating (often magnet=no); granite/granodiorite/pegmatite are
indistinguishable on asked properties; benchmark harnesses
(`nine_check.py` etc.) are stale and measure the colour matcher, not the
rock loop. These are prioritised in Phase 2/3.

### Design / UX / menus & lists / global readiness
- Home: 3-step guidance (Photograph → Compare → Confirm) and the on-device
  privacy/estimate line now render (strings existed unused); notebook row
  says "account needed" when signed out.
- Capture: photo tips moved **before** the buttons, headed "For a good photo";
  privacy note + first-download size shown before tapping.
- Question screen: progress ("Question 2 · 4 candidates left"), undo,
  tappable decline candidates, field-tests shortcut, save card.
- Lists: library list renders incrementally (60 + "Show more (n of total)")
  instead of every row; My Samples gained search, per-sample tags, and a
  printable specimen label; notebook/My Library empty states gained a
  "photograph a specimen" CTA; English long-form absence now explained
  ("Arabic for now; facts above complete in English") instead of silent.
- Accessibility: visible keyboard focus on camera/gallery labels
  (`:focus-within`), live regions/progressbar roles on loading, stage, error
  and search-count, meaningful specimen-photo alt text, 44px touch targets
  (chips, small buttons, segmented control, notebook delete, language button),
  primary-gradient contrast darkened (#8B5CF6 → #7C3AED start), reduced-motion
  respected by JS smooth scrolling and landing drawer, landing drawer
  `inert` + focus in/out, whole encyclopedia/species rows are single links.
- PWA/SEO/share: canonical, hreflang ar/en/x-default, og:locale + alternate,
  Twitter title/description/image, JSON-LD WebApplication, bilingual meta
  description, brand kept in `<title>` ("Lithos: …"), hero preload, app-shell
  canonical, manifest `id`, `display_override`, shortcuts (Identify /
  Encyclopedia), theme/background aligned to app ground (#0E0B18), bilingual
  load-failure screen with retry, `<noscript>` on landing and app.
- Result honesty: estimate disclaimer now always shown (not only with a
  Gemini key); similarity vs confidence labelling kept distinct.

### Professional AI chat
- Empty state: expanded, context-aware suggested prompts (explain my result,
  compare two types, field-test help with safety, exam-style questions).
- Sending: typing state with **Stop**, 60s timeout, offline-specific message,
  quota/bad-key/model errors keep the conversation and offer Retry + Settings;
  typed message is never lost. **Retry** and **Regenerate** and **Copy** on
  answers; **New chat** control; history persists on-device for signed-in
  users (guest stays ephemeral, labelled honestly).
- Rendering: escaped-then-formatted output (bold, code, headings, lists,
  tables) — no raw HTML from the model; library photos under named types kept.
- Keyboard/scroll: Enter sends on desktop (Shift+Enter newline; phones keep
  Enter as newline), auto-scroll only when already near the bottom (reading
  position preserved across re-renders), composer above keyboard/safe area
  (existing visual-viewport handling kept).
- Grounding prompt: prefer Lithos encyclopedia values and name the entry,
  never invent citations/measurements, state uncertainty, suggest the field
  or lab test that would settle it. Device-only Gemini key model preserved;
  keys are never logged or exposed.
- Live API behaviour was **not** tested (needs Ahmed's key; not requested).
  States were reviewed in code; mock/live verification is still pending.

### New local features (`app/features.js`, menu: Tools / Learn & discuss / Settings)
- **Compare two types** side by side: decisive differences highlighted, the
  separating test named first, pronunciation buttons (speech synthesis).
- **Shareable result card** (PNG via Web Share or download) and **PDF report**
  (print view) with candidates, date, photo, disclaimer, confirmation tests.
- **Learn mode:** quiz from real library data (hardness/formula), score and
  streak persisted on-device.
- **Guided field tests** with safety warnings (hardness, streak, magnet,
  acid only dilute/with protection/never unknown samples, general safety).
- **Field tools:** grain-size classifier with bank-card scale guidance,
  optional region context (hint only, explicitly does not change results),
  backup export/restore (auth/keys excluded), large-text and
  colour-vision-safe toggles, fossil/gemstone lab-confirmation warning.
- **Privacy dashboard:** what is stored on this device (keys + sizes), export,
  delete-this-device-data with confirmation.
- **Correction flow (opt-in):** correct-type + note queued locally with
  explicit consent; exportable; nothing uploaded (no backend endpoint yet).
- **My Samples:** search, tags, printable labels (existing export/sync kept).

### Discussion workspace (students / professors / TAs — and any group)
- **Built now (local-first frontend):** create workspace (professor/TA/student
  role), invite code + share, join by code on-device, posts with tags,
  pinned announcements (professor/TA), comments, best-answer marking,
  search, report, moderator hide, workspace rules text. Stored on-device.
- **Built but needs backend/approval to activate:** `docs/workspace-schema.sql`
  — Supabase/Postgres schema + row-level-security policies (workspace-only
  visibility, pending/approved/muted/banned members, moderator roles,
  reports, private photo bucket plan, rollback = drop tables). **Not deployed.**
  Cross-device join, member approval across devices, notifications/realtime,
  and photo attachments need Ahmed to approve applying the schema to the
  existing auth project and a moderation policy. No external accounts were
  created and no keys/passwords were requested.

### Encyclopedia & information-accuracy audit (counts, before = after unless fixed)
- Advertised numbers verified against data: **277 entries** = 76 minerals
  (52 identified + 24 tier-2) + 201 rocks (30 identified + 171 reference/extra);
  **6,328 species** in `app/mineral_index.json` (Wikidata CC0, names/formulas;
  Arabic labels flagged in-file as unverified community candidates).
- Duplicate IDs: **0**. Inverted hardness/SG ranges: **0**. Broken photo
  references: **0**. Minerals with photo: 76/76. Rocks with photo: 200/201
  (granofels has none — honestly shown as no photo). Credits present for
  76 mineral + 201 rock photos. Internal encyclopedia links checked on
  disk: 0 broken (8 apparent hits are JS template strings, not links).
- Missing formula: 1 mineral — limonite, correctly: it is a field name for a
  mixture, and its entry says so. Not a gap to fabricate over.
- Long-form sections: 82 entries have `long` notes; 22 of those lack a `src`
  list (mostly common rocks: basalt, granite-family, sandstone, marble…).
  129 of 171 rocks2 entries have a lead but no long sections; 16 are marked
  reference entries. English long-form is absent (now labelled in UI).
- Identification properties: `props.json` covers 44 types, all present in the
  library; reference entries remain excluded from photo-ID answers per
  `docs/library-rules.md`.
- Nothing scientific was invented to fill gaps. Remaining gaps need verified
  sourcing (see roadmap): sources for the 22 long entries, long sections for
  129 rocks2 entries, English long-form, granofels photo, verified Arabic
  species names.

### UX usefulness checklist (main flows checked in code)
- [x] First identification: home → camera/gallery (tips + privacy + download
  size first) → quality note → questions with progress/undo/skip → answer or
  honest decline with alternatives, tests, save, share. No dead ends: model
  failure retries with photo kept; decline offers field tests.
- [x] Encyclopedia/mineral browsing & search: search re-renders list+article,
  count announced, clear/empty states, incremental list rendering, reference
  entries badged, English gaps labelled.
- [x] Samples/notebook: empty-state CTA, search/tags/labels, export CSV/JSON,
  account requirement labelled before tapping.
- [x] Account/profile: sign-in/up/reset flows unchanged; chat persistence now
  actually follows sign-in state; privacy dashboard + backup/restore.
- [x] Language/theme switching: visible switch everywhere, persisted, landing
  and app agree; theme choice preserved.
- [ ] Live-device verification (real phone, camera, model download, Gemini
  with a real key, screen reader) — not possible in this environment; pending.

### Tests run
- `node test/identify.test.js` — 7 tests pass (crop plan exactness,
  applyAnswer, confirmQuestion, negative-logit/asked handling, split choice,
  imageQuality flags, old-vs-new question simulation above).
- `node --check` on all app JS + both service workers — pass (sw.js failed
  before the conflict-marker fix).
- Local static smoke test: `/`, `/app/`, `/app/features.js`, `/app/data.json`,
  `/enc/`, both manifests — HTTP 200.
- Not run: build scripts (documented build needs absent external inputs and
  would rewrite generated files), nine-photo benchmark (photos absent),
  live Gemini/chat, real-device/PWA install, assistive-technology pass.

### Files changed
`index.html`, `manifest.webmanifest`, `app/index.html`, `app/app.js`,
`app/app.css`, `app/ui.js`, `app/identify.js`, `app/rock.js`, `app/sw.js`,
`app/manifest.webmanifest`, new `app/features.js`, new
`docs/workspace-schema.sql`, new `test/identify.test.js`.
Known structural debt (unchanged, documented): checked-in `build/site/`
sources have drifted far behind the shipped `app/` files (app.js 3,092 vs
4,203 lines; app.css 534 vs 1,761), and the documented build needs external
inputs not in the repo — a normal rebuild is not reproducible from the repo
alone. Changes were made in the shipped app files; do not rebuild blindly.

---

## Alignment with ROADMAP.md (phases 0–5, per-user journeys)
- **Phase 0 (foundation/measurement):** baseline + rollback preserved, local
  branch, this summary, baseline counts/audits above, question-selection
  simulation measured before/after. Time-to-result and lookup-success on real
  devices still need the university pilot.
- **Phase 1 (global foundation):** bug fixes, language, accessibility, menus/
  lists, encyclopedia audit, chat, onboarding (below) — done locally as above.
- **Phase 2 (useful/fun identification):** quality guidance, compare,
  property ID (existing key + identify screens), guided safe tests, share
  card/PDF, My Samples search/tags/labels/backup, learn quiz, correction
  queue — done locally; calibrated smart capture, true QR, level paths and
  daily-challenge service remain roadmap.
- **Phase 3 (university/workspace):** local-first workspace + schema draft
  done; backend activation, assignments/worksheets, pilot = approval/external.
- **Phase 4 (geologist/exploration):** field tools, grain/scale, region hint,
  large-text/colour-vision, safety warnings done locally; offline region
  packs, thin-section, verified-expert review = external/partnership.
- **Phase 5 (global spread):** PWA/SEO/share, privacy dashboard, pronunciation
  done locally; more languages, stores, sync, crash reporting = roadmap.
- **Per-user journeys:** onboarding goal choice (student, professor/TA,
  geologist, exploration, researcher/lab, hobbyist/collector, general public)
  orders home shortcuts only — **no feature is locked by goal**; permissions
  apply only to workspace moderation and precise-location-style data.
  Discovery-of-the-day and one-question challenge give the exploration loop
  without slowing urgent lab/field tasks (primary photo action unchanged).
- **Onboarding/introduction implemented:** skippable first-run tour with
  3-step explanation, goal selection (changeable anytime via Help), demo
  specimen (gabbro library photo), home start banner until completed,
  contextual Help screen, teaching empty states.

## Phase 2 — built, needs Ahmed's approval/access to activate
1. Workspace backend: apply `docs/workspace-schema.sql` to the existing
   Supabase project (Ahmed approves; then wire frontend to it, member
   approval, photo bucket, rate limits, notifications/realtime later).
2. Correction queue upload endpoint + consent/privacy policy for contributed
   corrections/photos; then model retraining pipeline.
3. Password-reset email delivery verification (docs already flag the
   2/hour built-in mailer as unverified; needs a real mailbox test / SMTP).
4. Publishing this branch (GitHub Pages) — only on Ahmed's explicit approval.

## Phase 3 — blocked/external, with owner and next step
- **Labelled benchmark dataset** (owner: Ahmed + university partners):
  specimen-grouped photos with verified IDs; gate for crop-set/aggregation/
  head changes and any accuracy claim. University pilot should measure:
  identification success, time-to-result, encyclopedia lookup success,
  AI-chat usefulness, errors reported.
- **Encyclopedia completion:** verified sources for 22 long entries, long
  sections for 129 rocks2 entries, English long-form, granofels photo,
  verified Arabic species names — needs authoritative sourcing/expert review,
  not generation. Citation/version history per entry belongs here too.
- **More languages, native/store presence, monetization, expert/community
  review at scale, museum/university verified-specimen partnerships** —
  need accounts, partnerships, or policy decisions.
- **Smart capture v2** (second angle/scale photo, calibrated quality gates),
  **location priors + offline region packs**, **AR scale/thin-section mode**,
  **fossil/gemstone modes**, **QR specimen labels** (printable labels shipped;
  true QR encoding + scan-to-open pending), **classroom mode** (assignments,
  printable worksheets, student-safe mode — workspace is the foundation),
  **learn level paths/daily challenge service**, **voice search** beyond
  dictation/pronunciation, **crash/quality reporting** (opt-in,
  privacy-preserving), **performance budgets + localization QA** on real
  low-end devices.

### Decisions still needed from Ahmed
1. First-run language rule (Arabic-if-listed, else English) vs Arabic-always.
2. Approve workspace schema deployment + moderation policy, or keep local-only.
3. Supply the nine labelled photos (or a larger benchmark) for real
   before/after accuracy measurement.
4. Verify password-reset email delivery from a real mailbox.
5. When ready: approve publishing; until then everything stays local.

## QA + UX pass (Ahmed: test everything; add UX ideas)
Full results in `~/workspace/rockid/TEST-REPORT.md`. New `test/qa.test.js`
(14 tests) plus existing `test/identify.test.js` (7) pass; static-server smoke,
9,562-reference link crawl, precache/manifest/data validation done.
Bugs fixed: guide font/hero paths (18 refs), missing English long-section
headings (AR/EN parity now 283/283), workspace pin/hide permission enforcement,
backup-import validation, robust delete-local, quota error message, PDF photo
escaping, form-field labelling, locale source separator.
UX added: universal search (encyclopedia + species index + samples + tools +
workspace, recent searches), continue-where-you-left-off, Simple/Professional
detail toggle (no locked features), tap-a-term glossary, autosave drafts for
workspace/correction text, contextual next actions, sunlight/field mode,
pinned home shortcuts. Still local only; nothing published.

## Bold colourful explorer redesign (direction 3) — 2026-12-18
Ahmed rejected the published A+B+C museum interface ("الواجهه وحشه قويييييي"),
asked for a from-scratch redesign, and chose direction 3 from
prototypes/redesign-v2/3-bold-explorer.html ("اعمل دا").
- Identity everywhere: paper #FFF7E8, ink #191410, yellow #FFC531, coral,
  teal, blue, pink; 2.5px ink borders, hard offset shadows, sticker badges,
  pill buttons, rotated accents, quest/level energy in home/learn.
- Surfaces: landing (playful hero + marquee), app shell/nav/home/identify/
  result/encyclopedia-in-app/samples/AI chat/learn/tools/workspace/account/
  settings/help/search, guide AR/EN, encyclopedia + species AR/EN
  regenerated from build/enc_site.py + build/enc_en.py.
- Dark/field mode harmonized on ink with the same vivid accents.
- Encyclopedia CSS extracted to one shared enc/enc.css (was inlined in 562
  pages): root precache 10.25 MB -> 3.77 MB. Cache names bumped to explorer.
- Design tests rewritten for direction 3 (palette, no museum hexes, hard
  shadows/ink borders); contrast >= 4.5:1 both themes, 44px targets,
  reduced motion. Full suite: 12 suites, 115 tests passed; link crawl
  575 HTML, 0 broken.
- Data honesty unchanged: 277 entries, 6,324 species. Workspace backend
  still separate/unapproved. Rollback 6547d8b (v3.7) preserved.

## Final overnight completion — 2026-12-18 (supersedes design sections above)
Ahmed rejected the museum A+B+C design, the bold colourful explorer, the dull
dark live look, and the dark/muddy Living Strata mockup. Final direction
shipped and published to GitHub main: **bright, clean, professional,
photo-led** premium science app.
- Arabic-first default on landing and app (saved explicit choice still wins;
  EN/عربي control shows both languages with the active one marked).
- Simple Egyptian-friendly Arabic copy on key surfaces («الصخرة دي اسمها
  إيه؟», «صوّر بالكاميرا», «اختار صورة من الموبايل») with equally simple
  English and bilingual key terms (اللمعة Lustre، الصلادة Hardness،
  المخدش Streak). Full-app copy sweep in this voice is still pending.
- Many live/animated geological backgrounds (strata, crystal, lava glow,
  aurora, shimmer) as light subtle motion; transform/opacity only,
  reduced-motion still, paused when hidden.
- Real specimen photos front and centre (hero + destination cards);
  image fallback so standalone previews retry from the live site; credits
  wrap without clipping; toast/notice is a horizontal pill that never
  overlaps the bottom nav (root cause was `inset-inline:50%` collapsing
  width to a vertical column).
- Bottom nav fixed to 5 columns with safe bottom padding; no developer/
  internal copy anywhere user-facing.
- First measured photo-ID benchmark (`test/benchmark/RESULTS-2026-12-18.md`):
  112 in-library labelled photos, top-1 29.5%, top-3 54.5%, family top-1
  57.1%; question-loop simulation 56/79 correct with truthful answers.
  These are optimistic upper bounds (in-library leakage), NOT field
  accuracy. No identification code changed on this evidence; held-out
  photos and head retraining are the recommended next steps.
- Gallery before the current photo-expansion round: 254 licensed photos
  across 143 of 277 entries. Expansion for entries without gallery is in
  progress; counts will be updated when it lands. No unlicensed or AI
  specimen photos.
- Tests: all 12 suites passed (115 tests) after merging Instinct's
  parallel pushes. Rollback baseline 6547d8b (v3.7) preserved, no
  force-push. Workspace backend remains off/unapproved. No "100%
  accurate" or flawless claim: zero known test failures at publish time,
  real-device and held-out accuracy verification still pending.
