# Lithos UX flows — audit at b44387b and redesign targets

Ahmed chose **A (light geological museum) as the base + B (dark field mode) +
C (playful learning/discovery elements)**, and rejected the current UI/UX —
flows included, not only styling. This document audits the main journeys as
they are at `b44387b` (pre-redesign), counts taps, names the hidden
destinations / duplicate labels / dead ends, and sets the target counts and a
per-journey simplification checklist under the new information architecture:

- **Bottom nav, 5 items:** Home · Encyclopedia · **Identify** (prominent
  centre, = capture) · Workspace · My samples (= mylib).
- **Top bar:** logo → home, universal search, عربي/EN, account, assistant
  **in the layout** (not floating).
- **More drawer:** organised groups for everything else.
- **Theme:** light (A museum) by default; dark (B) is the optional field mode.
- Egyptian universities first, **not university-only**; Arabic + English equal.

Companion contract tests: `test/design.test.js` (palette, default theme, nav
shape, no floating capsule, fonts, contrast, touch targets, reduced motion).
This file is the flow contract those tests cannot express.

## How taps were counted

- Start point is **app home already loaded**, on a phone, Arabic UI, unless a
  journey says otherwise. Landing page / PWA install are noted separately.
- A tap is a deliberate tap on a control, row, chip or field. Typing is not a
  tap (written `+type`). The OS camera shutter / gallery pick counts as 1 tap.
- Shortest **discoverable** path: the route a first-time user can find from
  visible labels. Conditional shortcuts (goal shortcut, pinned shortcuts,
  continue rows, a home row below the fold) are noted but not counted as the
  main path, because they depend on state or scrolling.
- Scrolling is not a tap, but every required scroll past unrelated content is
  flagged — on a low-end phone in a lab, scroll-and-hunt is the real cost.
- "Result" for identification = the first ranked result screen. Confirmation
  questions after that are variable (0–several; measured average ≈1.9 in
  `test/identify.test.js`) and are counted separately where relevant.

## Tap counts: before → target

| # | Journey (from app home) | Before (b44387b) | Target (new IA) | Where the taps go |
|---|---|---|---|---|
| 1 | First open + onboarding → first identification | **5** via the tour (Start row → goal chip → "Start with a photo" → gallery → OS pick), 4 if goal skipped, 2 if tour ignored entirely; +1 if the installed PWA detours through the landing page first | **2** (Identify/camera → OS pick); goal choice is 1 optional inline tap that never blocks | Tour must not be a gate; see §1 |
| 2 | Identify: photo → result (returning user) | **2** from the home hero (gallery/camera → OS pick); **3** via the bottom Capture tab (tab → gallery → pick) | **2** from home, **3** from any other screen (centre Identify → camera/gallery → pick) — no regression | Already short; the problem is 4 competing entry points, §2 |
| 3 | Encyclopedia lookup of a named mineral | **3** (Encyclopedia tab → search field → +type → result row) | **3** (top search → +type → result, or Encyclopedia tab → field → result); **2** if the top search field is directly typeable | Count is fine; label + article placement are not, §3 |
| 4 | AI chat: ask a question | **3** if you find the top-bar assistant (assistant → field → +type → send); the big floating capsule with a near-identical label goes to a *different* screen (describe-by-words) | **3** typed (assistant → field → +type → send), **2** via a suggestion chip; one assistant entry only | Duplicate destination is the bug, §4 |
| 5 | Workspace: post a discussion (workspace already created/active) | **5** (More → scroll drawer → Workspace → title field → +type → body field → +type → Post) | **4** (Workspace tab → title field → +type → body field → +type → Post) | Drawer burial + composer clutter, §5 |
| 6 | Learn: start a quiz | **3** (More → scroll drawer → Learn → first answer); 2 via the home daily-challenge row if scrolled to | **2** from the home discovery card (card → first answer); **≤3** from anywhere via More → Learn → answer | Two quiz systems stacked on one page, §6 |
| 7 | Samples: find a saved sample | **3** via drawer (More → scroll to bottom group → Notebook/My library → sample row); 2 via the home notebook row if scrolled to — and the row opens the *encyclopedia entry*, not the sample | **2** (My samples tab → sample row → sample detail); +1 tap if searching by name | Two sample systems, no sample detail, §7 |
| 8a | Settings: change language | **1** (top-bar EN/AR button) | **1** (top-bar عربي/EN) | Keep; make the control say what it does, §8 |
| 8b | Settings: change theme | **3** (More → scroll drawer → Settings → scroll past account/language → theme chip) | **≤3** (More → Settings → field-mode toggle), with the toggle visible without scrolling past unrelated cards | Named modes, not "light/dark", §8 |

No journey may get *longer* under the new IA. Journeys 2, 3 and 8a are already
at their floor — for those, the redesign wins on clarity (one label, one
primary action, predictable placement), not on count.

## What is wrong today (cross-journey findings)

### Navigation hides most of the product

- Bottom nav is 4 items (Capture · Encyclopedia · More · Profile) and **Home
  is not one of them**. The top-bar brand links *out* of the app to the
  landing page (`../index.html`); Home itself is only reachable from inside
  the More drawer or from stray "retake" buttons. There is no predictable
  "take me home" inside the app.
- The More drawer holds **25 entries**: Home, account/sign-in, a 13-item
  "Tools" group (search, smart capture, rocks, identify-by-properties,
  compare, field tests, QR labels, modes, field tools, guided, kit, map,
  rock tree), Learn & discuss (learn, classroom, workspace), Settings
  (settings, privacy, help, about), My account (profile, notebook, mylib).
  Workspace, learn, samples, settings and search — five headline features —
  are all behind More + scroll. The samples entries sit in the *last* group.
- On top of that: a floating capsule (describe-by-words), a top-bar assistant
  button (chat), a desktop-only assistant pill (describe again), a back-to-top
  floater, and home rows that appear/disappear with state (onboarding,
  search, continue, pins, goal shortcut, discovery, smart capture,
  classroom). The same destination can be in 0, 1 or 3 places depending on
  state, so placement cannot be learned.

### Duplicate labels, duplicate destinations

One destination, several names (Arabic shown; English mirrors it):

| Destination | Names in use today |
|---|---|
| Encyclopedia (`enc`) | الموسوعة (tab/home) · المكتبة (screen title, `nav_library`) · مكتبة in body copy |
| Samples | دفتر العينات (home) · الدفتر (drawer) · عيناتي (next-actions, search) · مكتبتي (mylib title/drawer) · عيناتي والدفتر (search suggestions) — and notebook ≠ mylib, two different stores |
| Assistant | المساعد الذكي = chat (top bar) **and** describe-by-words (capsule label, desktop pill); اسأل ليثوس = describe (home, capsule after language sync); مساعد Lithos (chat header); اسأل الذكاء (next-actions) |
| Identify | تصوير (tab) · التقط صورة (home heading) · افتح الكاميرا / من المعرض (buttons) · تصوير ذكي موجّه (separate route) · تعريف (identify-by-properties) · المسار الموجّه (guided) |
| Account | ملفي (tab) · ملفي الشخصي (aria/profile) · حسابي (drawer, twice: sign-in row + group name) · الحساب (top bar/settings) |
| Learn | تعلّم واختبر نفسك (drawer/title) · تعلّم واكتشف (page heading) · تعلّم وكويز (search) · تحدي اليوم ومسارات التعلم (home row) |
| Workspace | مساحة النقاش (drawer/title) · الفصل الدراسي والمهام (classroom, a second surface over the same store) |
| Help/onboarding | مساعدة وجولة تعريفية (drawer) · مساعدة (title) · جولة تعريفية (start title) · ابدأ من هنا (home row) · إعادة الجولة واختيار الهدف (help) |

Search suggestions (`TOOLS` in `app/features.js`) even list capture and
encyclopedia **twice each** under different names.

### Dead ends and orphan screens

- Contextual routes with no nav entry: `correct` (only from result
  next-actions), `start` (home row until onboarded, then only via Help),
  `save`, `result`, `rock`, `regions` (need a live photo; cold deep links
  bounce to Capture with an explanation — good, keep), `reset`.
- Notebook sample rows open the encyclopedia entry for the type; there is no
  sample detail screen, so "find my sample" ends at a generic article.
  Mylib rows are not tappable at all (only Edit/Label/Delete buttons).
- Guest chat is wiped on leaving the chat screen (by design, labelled in the
  footer) — back into chat starts empty; the redesign must keep that
  behaviour *visible before* the user leaves, not only in a footer.
- Result screen next-actions render up to ~11 equal-weight buttons
  (encyclopedia, compare, discuss, QR label, ask AI, photograph, field test,
  learn, my specimens, share, report, correct). No single primary action;
  "confirm with tests" competes with all of them.

### Empty / loading / error states exist but are inconsistent

Good bones already: encyclopedia no-results with nearest entries + clear
search, chat busy/error with retry/stop, workspace "no posts yet", notebook
and mylib empty states with a capture CTA, result busy stages, offline
fallbacks. Gaps: species-index loading in universal search is silent;
the ~25 MB first-identification model download is only announced on the
Capture screen, not before the home hero buttons that trigger it; learn has
no empty/finished state distinct from the question list; error copy mixes
"check Settings" detours with in-place retry. The redesign keeps the good
states, gives every list/screen the same three-state pattern (see checklist).

## Per-journey audit + simplification checklist

The coordinator's redesign must satisfy every box. Counts are the target
column above.

### 1. First open / onboarding → first identification (5 → 2)

Before: first-run home shows the hero (camera/gallery/describe) plus, below
the fold, a "Start here: short tour and goal choice" row. Following it costs
Start row (1) → goal chip (2) → "Start with a photo" (3) → capture screen →
gallery (4) → OS pick (5). The tour's demo specimen is a static photo with
text; there is no try-it identification. An installed PWA first detours to
the landing page (+1 tap on "Open the app"). The model-download cost is not
mentioned until the capture screen.

- [ ] First screen is usable with **zero** onboarding taps: one clear primary
      action (Identify) with a real specimen photo (A museum hero), not a
      drawn cube.
- [ ] Goal choice (student / professor-TA / geologist / exploration /
      researcher / hobbyist / just curious) is a single optional inline row
      of chips on home or a dismissible card — 1 tap, skippable by ignoring
      it, changeable later in Settings/profile, and it only re-orders home
      cards. It never locks a feature and never gates identification.
- [ ] If a tour survives, it is ≤3 screens, every screen has Skip, the last
      screen's primary button opens the camera/gallery **directly** (no
      capture interstitial), and replaying it lives in Help under one label.
- [ ] The one-time model download size + offline-afterwards promise is stated
      *before* the first camera/gallery tap, in Arabic and English, with a
      progress state and a cancel/continue-offline path — not discovered
      mid-flow.
- [ ] Installed PWA opens into the app (or the landing detour is removed);
      first identification from a cold open is ≤2 taps + download wait.
- [ ] Arabic-first for Egyptian universities, but language is switchable in
      1 tap from the first screen (top bar), and nothing about onboarding
      assumes a university account.

### 2. Identify: photo → result (2 → 2, clarity fix)

Before: home hero gives camera (1) → shutter (2) or gallery (1) → pick (2).
But there are four entry points with four names (hero buttons, Capture tab,
smart-capture route, describe button) and the hero presents three equal big
buttons. Via the tab it is 3 taps. After the photo, the result screen stacks
photo, quality note, confirm-tests, regions, retake, match/model/rock cards,
save card and ~11 next-action buttons.

- [ ] Exactly one Identify destination: centre bottom button (labelled
      عرّف / Identify everywhere — tab, home hero, drawer, search, titles).
- [ ] Capture screen: **one primary** (camera), one secondary (gallery),
      one quiet text link (describe in words / identify by properties).
      Smart-capture guidance (second angle, scale, light) is folded into
      this screen as inline tips/checks, not a separate route/destination.
- [ ] Home hero primary button goes straight to camera/gallery choice in
      ≤2 taps total; centre button from any screen reaches the picker in ≤3.
- [ ] Result screen hierarchy: answer + confidence + alternatives first;
      **one primary next action** (confirm with the decisive test, or save
      when already confident); everything else (encyclopedia, compare,
      discuss, ask assistant, share/report, correct) in one clearly
      secondary row/menu with the same labels as elsewhere.
- [ ] Confirmation questions: progress ("question 2 of ~4"), one question per
      screen or one clearly-scrolling list, Skip and Undo always visible,
      and a visible "see result now" exit — never a forced march.
- [ ] Loading state names the stage (reading photo → matching → ranking) and
      survives slow phones; error state offers retry + gallery + describe
      without losing the photo. Back from result returns to capture/home,
      never out of the app; retake is labelled retake, not "home".
- [ ] Field mode (B) keeps the same flow with bigger targets/contrast; no
      flow step exists in only one theme.

### 3. Encyclopedia lookup of a named mineral (3 → 3, or 2)

Before: Encyclopedia tab (1) → search field (2) → type → result row (3),
then the article renders *below* the list and the page scrolls to it. The
tab says الموسوعة, the screen title says المكتبة. Universal search exists
but is a home row below the fold / a drawer item, and its species results
are dead text (name + formula, no entry link). The list pre-opens the first
entry's article, so the screen looks "already answered" before searching.

- [ ] One name everywhere: الموسوعة / Encyclopedia (tab, title, search,
      drawer, result next-actions, static site). "Library/المكتبة" is
      retired or reserved for exactly one thing — not both.
- [ ] Top-bar universal search is visible on every screen; tapping it focuses
      the field (keyboard up) so lookup is search (1) → type → result (2).
      Encyclopedia tab path stays ≤3.
- [ ] Search accepts Arabic name, English name, formula and common
      misspellings (keep the forgiving matcher); results show photo thumb,
      both names and formula; species-index hits are tappable or clearly
      labelled "index only" with a path to the full index.
- [ ] Tapping a result opens the entry as its own screen (back returns to the
      list with query + scroll preserved), not an article appended under a
      60-row list. Entry screen: photo, key facts, then long text, sources,
      and next actions (identify a photo, compare, discuss, ask assistant,
      learn) with global labels.
- [ ] Empty state: "no match for X" + nearest entries + clear-search +
      ask-assistant, in both languages. Loading state for the species index
      is visible, not silent.
- [ ] Browse (families/classes) is reachable from the encyclopedia home in
      1 tap and uses the same entry screen; no separate "rocks/tree" labels
      for the same content.

### 4. AI chat: ask a question (3 → 3, one door)

Before: the top-bar assistant button (المساعد الذكي) opens chat (1) → field
(2) → type → send (3). But the floating capsule — the biggest, most
thumb-friendly element on home/capture — carries a near-identical label
(اسأل ليثوس / المساعد الذكي) and opens describe-by-words instead. The home
hero's third button also goes to describe. A user who taps the obvious
thing lands in the wrong flow and must back out.

- [ ] **No floating capsule.** The assistant lives in the layout (top bar),
      one entry, one label: المساعد / Assistant (chat), everywhere.
- [ ] Describe-by-words becomes a mode *inside* Identify (or inside the
      assistant with a visible mode switch), labelled distinctly:
      صِف العينة بكلماتك / Describe it in words. It is never labelled
      "assistant".
- [ ] Asking is ≤3 taps typed, ≤2 via a suggestion chip; the composer is
      focused on entry where the platform allows; suggestion chips are
      contextual (specimen/result/entry the user came from) and the context
      chip is visible and removable.
- [ ] No-key / offline / quota / timeout states say what happened and offer
      the next step in place (retry, stop, settings link) without losing the
      question; the assistant never dead-ends. What needs a key or network
      is stated *before* the first send, not after a failure.
- [ ] Answers link named minerals/rocks to their encyclopedia entries and
      offer compare/discuss/save with global labels; uncertainty is stated,
      sources cited where the entry has them.
- [ ] Guest-chat volatility is warned at the point of leaving (or the chat
      is kept on-device for everyone with a clear delete); back behaviour is
      predictable from every entry point.

### 5. Workspace: discussion post (5 → 4)

Before: More (1) → scroll past 13 Tools items → Workspace (2) → composer
with title, body, tags, entry-attach select, result-attach checkbox and two
post buttons (Post / Pinned announcement) → title field (3) → body field
(4) → Post (5). Creating a workspace first adds name + role + create (and
join-by-code explains the backend limit only after tapping Join).
Classroom is a second surface over the same store with its own label.

- [ ] Workspace is a bottom-nav destination (1 tap from anywhere).
- [ ] Posting is ≤4 taps: Workspace → title → body → Post. The composer is
      the primary action on the workspace screen ("New post" button or
      inline composer with title focused on tap); tags/attachments are
      collapsed under one "Add…" affordance, not five always-visible fields.
- [ ] One primary Post button; pinned announcement is a toggle/option inside
      the composer for professor/TA roles, not a competing second primary.
- [ ] First visit (no workspace): create and join are two clear choices on
      one screen; role choice is explained in one line (what professor/TA/
      student can do); the local-only / backend-not-activated limit is
      stated *before* creating or joining, in plain Arabic/English — a
      student in an Egyptian university must know whether classmates will
      see the post.
- [ ] Empty state invites the first question with an example; drafts
      autosave and are restored (keep current behaviour) with a visible
      "draft saved" hint; posting errors keep the text.
- [ ] A post can attach the current identification result / encyclopedia
      entry in ≤2 extra taps, and attached items link back to entry/result.
      Classroom features (assignments, worksheets) live *inside* the
      workspace under that name, not as a rival destination.
- [ ] Moderation/report/accept actions keep global labels; role permissions
      are enforced in logic (already tested) and explained where a control
      is absent for students.

### 6. Learn: start a quiz (3 → 2 from home)

Before: More (1) → scroll drawer → Learn (2) → the page stacks daily
challenge (5 questions inline), level paths, an in-progress path quiz, and
then the *old* learn view appended underneath — two quiz systems, one page,
no single primary action. First answer tap (3) starts. The home daily row
shortens it to 2 if scrolled to and noticed.

- [ ] One learn system, one name: تعلّم / Learn (drawer, home card, search,
      titles). Daily challenge and paths are sections of it, clearly
      separated; the legacy appended quiz is removed or merged.
- [ ] Home discovery card (C elements: discovery of the day, streak, daily
      challenge) starts the quiz in 2 taps (card → first answer); from
      anywhere else ≤3 via More → Learn → answer. Learn is in the More
      drawer's first group, not buried under Tools.
- [ ] Learn screen opens on one primary action (Continue / Today's
      challenge) with the first question reachable without scrolling past
      finished content; progress, XP/streak and score are glanceable, not
      a wall of text.
- [ ] Each question: photo where possible, 4 options ≥44px, immediate
      feedback with *why* + link to the encyclopedia entry, Next is the
      single primary; finishing shows score, streak, and next step
      (another path unit / identify a real specimen / discuss).
- [ ] Nothing is locked by level or goal; paths order, they do not gate.
      Fun stays light: no streak-shaming, no blocking popups, works offline
      and in both languages with Arabic academic terms + English names.

### 7. Samples: find a saved sample (3 → 2)

Before: two stores — notebook (specimens from identify-by-properties/result)
and mylib (labelled photos that feed matching) — with overlapping names.
Notebook via drawer: More (1) → scroll to last group → الدفتر (2) → row (3),
and the row opens the encyclopedia entry, not the sample. Mylib rows cannot
be opened at all. Both are account-guarded: signed-out users are bounced to
sign-in, which is only announced in small print on the home row.

- [ ] One destination: عيناتي / My samples (bottom nav). Notebook and mylib
      merge into one list (or one screen with two clearly named sections);
      every label everywhere says عيناتي / My samples.
- [ ] Finding a sample is ≤2 taps (tab → row); search-by-name/tag is a
      visible field on the samples screen (+1 tap), with recent samples
      first and filters that survive back-navigation.
- [ ] Row tap opens a **sample detail**: my photo, identification + confidence
      + alternatives, date/place/notes/tags, tests recorded, and next
      actions (encyclopedia entry, compare, discuss, ask assistant, QR
      label, report, delete) with global labels. Delete asks once and is
      undoable or clearly final.
- [ ] Local samples are viewable without an account; if sync/account is
      required for anything, that is stated on the samples screen itself
      before any sign-in detour, and sign-in returns to samples
      (`returnTo`, already supported).
- [ ] Empty state: one line + primary "Identify a specimen" (centre-button
      flow); no-sample search state offers clear-search. Saving from a
      result lands back on the result with a confirmation and a "view in
      My samples" link — the save loop is closed visibly.

### 8. Settings: language (1 → 1) and theme (3 → ≤3)

Before: language is already 1 tap (top-bar EN/AR), but the button shows only
the *target* code, so its meaning must be guessed. Theme is More (1) →
drawer scroll → Settings (2) → scroll past account and language cards →
فاتح/داكن chip (3). A separate "sunlight/field mode" toggle hides on home,
so there are two different "dark/field" concepts.

- [ ] Language stays 1 tap in the top bar, labelled عربي/EN (both names, the
      active one marked), identical placement in RTL and LTR; switching
      flips direction, labels and numerals consistently and keeps the user
      on the same screen with state intact.
- [ ] Theme is named by mode, not colour: المتحف (فاتح) / Museum (light) =
      default A, and وضع الميدان (داكن) / Field mode (dark) = B. One toggle,
      in Settings (≤3 taps) *and* mirrored in the account/More menu if
      space allows — same label, same state. The old home "sunlight mode"
      toggle is merged into field mode (larger text/targets included) or
      renamed so there is exactly one field concept.
- [ ] Default on first open is light (A) in both `index.html` and
      `app/index.html` (`data-theme="light"`), including the boot/loading
      screen and theme-color — no dark flash, no purple anywhere.
- [ ] Settings screen order matches frequency: language, appearance/field
      mode, account, assistant key, data/privacy, help/about. One primary
      action per card; saving a key gives visible confirmation.
- [ ] Settings, privacy, help and about are one More-drawer group with
      global labels; help contains the tour replay and glossary.

## Cross-cutting checklist (all journeys)

- [ ] **Five bottom destinations, always visible, same order** (Home ·
      Encyclopedia · Identify centre · Workspace · My samples), labels in
      Arabic/English, active state obvious, ≥44px targets. Desktop shows the
      same five names in the same order (top/side nav).
- [ ] **Top bar identical everywhere** (app, landing, encyclopedia): logo →
      app home (never out of the product), universal search, عربي/EN,
      account, assistant in layout. Back is present and predictable on
      sub-screens; back never exits the app from a deep link (keep the
      route-stack behaviour).
- [ ] **More drawer groups, ≤~5 groups, headline first:** Learn · Tools &
      field tests (compare, identify-by-properties, field tests, map, QR
      labels, modes) · Settings & help (settings, privacy, help, about).
      Nothing in the drawer duplicates a bottom-nav or top-bar destination
      under a different name; drawer order is stable and scroll-free on a
      typical phone, or the first group is fully visible.
- [ ] **One label per destination** from a single dictionary (route labels
      drive tab, drawer, search, titles, next-actions). Retired synonyms:
      المكتبة for encyclopedia, دفتر/مكتبتي for samples, المساعد الذكي for
      describe, تصوير for identify, ملفي/حسابي variants for account.
- [ ] **One primary action per screen**, visually distinct (A teal / B amber);
      secondary actions are quieter; destructive actions are separated and
      confirmed. No screen presents 3+ equal big buttons.
- [ ] **No hidden destinations:** every route is reachable from bottom nav,
      top bar, More drawer, or a labelled contextual next-action; contextual
      routes (correct, save, result) explain themselves and link onward.
      Search finds every destination by its one label in both languages.
- [ ] **No dead ends:** every screen links onward (result → entry/compare/
      test/save/discuss/assistant; entry → identify/compare/learn/discuss;
      sample → entry/report/discuss; post → entry/result; empty states →
      the action that fills them).
- [ ] **Three states everywhere:** empty (what + one action), loading (what
      is happening + progress where measurable), error (what failed + retry
      in place + data preserved). Same pattern, both languages, both themes.
- [ ] **Exploration loop (C, restrained):** home shows discovery of the day,
      continue-where-you-left-off, and one learning card; finishing a quiz
      or identification suggests the next discovery. Fun never blocks a
      lab/field task and never locks content.
- [ ] **Audience:** Egyptian-university-first (Arabic academic terminology
      with English names, course workspace, lab/field practicals, offline
      and low-end phones) without university-only framing — hobbyists,
      collectors, professionals and the general public see themselves in
      goal choices, examples and copy; no account is required for core use.
- [ ] **Accessibility floor:** contrast ≥4.5:1 for text/muted/primary pairs
      in both themes, ≥44px targets, visible focus, reduced-motion support,
      RTL/LTR parity. Enforced by `test/design.test.js` + `test/a11y.test.js`.
- [ ] **Visual contract:** A ivory/teal/copper light default, B
      graphite/amber dark field mode, no `#0E0B18` / `#A231FD` / purple
      gradients in `app/app.css`, `index.html`, `app/index.html`; ≤2 font
      families per language with `@font-face` files matching family names.

## Acceptance

A redesign build passes this document when: the tap table targets hold on a
phone in Arabic and English; every checklist box is demonstrably true in the
running app (not only in prototypes); `node test/run-all.js` passes including
`test/design.test.js`; and no journey requires an account, a network
connection, or knowledge of a hidden gesture for its core step. Publishing
still requires Ahmed's explicit approval.
