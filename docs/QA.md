# Lithos — QA infrastructure & audit (branch `muse/next-qa`, base `d206f5b`)

Test infrastructure + audit only; no feature code changed except one proven
one-line bug fix (below). Designed to catch regressions when the data /
engineering / features / design worktrees are integrated. Nothing pushed,
published, or deployed.

## Run everything

```sh
node test/run-all.js        # all 8 suites, non-zero exit on any failure
node test/links.test.js --report   # link crawl with counts + broken list
```

| Suite | Tests | Covers |
|---|---|---|
| `test/identify.test.js` | 7 | existing identification logic |
| `test/qa.test.js` | 14 | existing data/DOM/chat/workspace QA |
| `test/perf.test.js` | 7 | size budgets, boot payload, precache, render timing, incremental lists |
| `test/i18n.test.js` | 8 | AR/EN parity, placeholders, `t()`/`L()` coverage, raw keys, dir/lang, formats |
| `test/a11y.test.js` | 5 | DOM scan all routes AR+EN, heading order, CSS targets/focus/motion, token contrast |
| `test/links.test.js` | 6 | internal link/asset crawl, CSS `url()`, manifests, SW precaches, data photos |
| `test/flows.test.js` | 10 | mocked AI timeout/offline/stop/regenerate/retry/no-key; workspace role matrix |
| `test/integration.test.js` | 9 | route reachability, dead ends, cross-links, deep links, trust pages, PWA, offline/update/error |
| **Total** | **66** | shared fake-DOM harness in `test/harness.js` |

## Performance budgets (baseline d206f5b → ceiling, ~15–25% headroom)

Raise a budget only deliberately, in the commit that justifies the growth.

| Asset | Baseline | Budget |
|---|---|---|
| `index.html` (landing) | 78,005 B | 96 KB |
| `app/index.html` (shell) | 16,722 B | 24 KB |
| `app/app.js` | 270,075 B | 310 KB |
| `app/features.js` | 58,706 B | 70 KB |
| `app/ui.js` | 36,277 B | 45 KB |
| `app/app.css` | 125,713 B | 145 KB |
| `app/data.json` | 645,544 B | 750 KB |
| `app/mineral_index.json` (lazy, search only) | 992,203 B | 1,150 KB |
| `app/species_photos.json` | 553,286 B | 650 KB |
| Boot JS (8 files) raw / gzip | 405,122 / 126,420 B | 470 / 150 KB |
| CSS gzip; first-load JS+CSS+data gzip | 26,889; ~310,677 B | 34; 360 KB |
| Root SW precache | 298 entries / 7.84 MB | 340 / 9.0 MB |
| App SW precache | 117 entries / 4.30 MB | 140 / 5.0 MB |
| Route render (median of 5, all routes × AR/EN) | worst ~4 ms | < 400 ms, < 60 KB HTML |

Also asserted: model (`.onnx`/`.wasm`) never precached; photo precache ≤ 100;
library renders incrementally (cap + "Show more"); universal-search results
capped (12 types / 8 species); `mineral_index.json` stays lazy.

## Bug found and fixed (proven by failing test)

- **Save-screen search input had no accessible name** (`app/app.js`,
  `#rockid-utype`): placeholder only. `test/a11y.test.js` failed on
  `ar/save: unlabelled field` before the fix. Fix: added bilingual
  `aria-label` mirroring the placeholder. One line; no behaviour change.

## Remaining risks / integration gaps, ranked

1. **`mylib` (My Library) has no entry point.** No menu, home, search, or
   profile link reaches it; it is reachable only after save/cancel-save, and
   `#mylib` deep link falls back to home. Repro: open the drawer and universal
   search — no My Library; visit `app/#mylib` — lands on Home. Pinned in
   `integration.test.js` (contextual + deep-link gap) so it cannot regress
   further, but the integrated product needs a real nav entry.
2. **Landing has no footer and no trust links.** Nav is only Encyclopedia /
   App / Guide (+ Sign in in drawer). About, sources/accuracy, privacy, and
   help exist in-app but are unreachable from the landing page — the front
   door does not present Lithos as one integrated product. Repro: load
   `index.html`, look for About/Privacy/Help — absent. Pinned (footer check
   logs the gap; flips when a footer lands).
3. **In-app encyclopedia detail has no contextual cross-links.** Opening a
   mineral/rock offers no Compare / Ask AI / Discuss in workspace / Field
   test actions, although compare and result screens have them
   (`nextActions`). Repro: `App.openMineral('quartz')` — only search +
   associated-mineral chips. Cross-links that do exist are asserted in
   `integration.test.js`.
4. **Heading-order debt on 20 routes** (no `h1`, `chat` has no heading at
   all, or `h1 → h3` skips): about, chat, compare, describe, enc, fieldtests,
   guided, help, identify, kit, map, mylib, notebook, rocks, save, search,
   settings, start, tools, tree. Pinned in `a11y.test.js`
   (`KNOWN_HEADING_DEBT`): new debt fails; the design replacement should
   clear the list and delete entries as it fixes them.
5. **Deep-link gaps + inconsistent account gating.** `#save`, `#rock`,
   `#more`, `#mylib` fall back to Home (pinned). Conversely `#notebook`
   renders signed-out, bypassing the account gate `App.go('notebook')`
   enforces — data is device-local so this is inconsistency, not a leak,
   but the integrated product should pick one rule.
6. **`app/render.html` is a stale dev harness shipped in the app folder.**
   Old build stamp, missing `db.js`/`auth.js`/`features.js`, and references
   a non-existent `/hold.png`. It is unlinked and unprecached (asserted in
   `links.test.js`) but publicly reachable by URL. Recommend deleting at
   integration.
7. **Dark-theme `--accent` contrast is 3.49–4.07:1** on panel/bg — fine for
   focus outlines, large text, and icons (≥3:1 asserted), not for small
   text. All text tokens (`--ink`, `--muted`, `--accent2`, `--ok`, `--warn`,
   `--bad`) pass WCAG AA 4.5:1 on bg/panel/panel2 in both themes; the check
   is token-driven so the new design palette is judged automatically.
8. **About is a view-level dead end** (no onward links to privacy/help/
   sources; shell chrome still navigates). Pinned in `integration.test.js`.
9. **Compare/correction screens render two 277-option `<select>`s**
   (~32 KB HTML, the largest route payload). Within budget today; watch if
   the encyclopedia grows — a searchable picker would also help usability.
10. Carried over from `TEST-REPORT.md`, unchanged: encyclopedia content gaps
    (195 short articles, Arabic species labels 415/6,328 — now floored in
    `i18n.test.js` so they cannot regress), workspace backend not deployed,
    no labelled photo benchmark, real-device/screen-reader/PWA-install and
    live-Gemini checks still need Ahmed/a pilot device.

## What is verified clean at base

- 568 shipped HTML files crawled, 17,754 internal references, **0 broken**
  (12 JS template fragments skipped and counted); CSS `url()` 13/13;
  manifest icons/shortcuts resolve; both SW precaches complete, no
  duplicates, all boot scripts covered; 552 data photo refs exist.
- 283 UI keys per language, exact parity incl. placeholders; 217 static
  `t()` keys all present; ~hundreds of inline `L(ar,en)` pairs checked
  (2 intentional Arabic-only notes); no raw keys/undefined/unfilled
  placeholders on any route in either language; `dir`/`lang` correct
  everywhere; landing 23/23 bilingual pairs complete.
- All routes AR+EN: no duplicate IDs, every `img` has `alt`, every
  button/link named, every field labelled (after the fix above), ARIA
  references valid; focus-visible, 44px targets, reduced-motion, zoom
  enabled.
- 34 router routes: 28 reachable from nav/menu/home/search/contextual
  buttons, 7 contextual-by-design, 0 orphans, 0 dead `go()` targets.
- Mocked AI: success/quota/bad-key (existing) + timeout, offline, stop,
  regenerate, retry-without-duplication, no-key (new). Workspace:
  professor/TA vs student pin/hide, accept ownership, report/comment,
  hostile inputs (missing post, bad index, empty fields, no workspace,
  unknown join code).
