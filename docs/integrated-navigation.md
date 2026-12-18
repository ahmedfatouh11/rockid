# Lithos as one integrated program — navigation & information architecture

Ahmed's direction: one complete program/website, not disconnected pages. This is
the engineering map of how the surfaces connect after the `muse/next-eng` work,
what was orphaned or inconsistent, and what remains for design/features.

## Surfaces

| Surface | URL | Role |
|---|---|---|
| Landing | `/` | Front door: app, encyclopedia, species index, guide, account |
| App | `/app/#/…` | Identify, encyclopedia (in-app), samples, notebook, chat, learn, tools, workspace, account, settings, help, about |
| Encyclopedia (static) | `/enc/`, `/enc/en/`, `/enc/minerals/`, `/enc/rocks/` | SEO/shareable articles, 277 entries |
| Species index | `/enc/species/` | 6,328 names/formulas |
| Guide | `/guide/`, `/guide/en/` | How to use it |

## One route stack in the app

Every app screen is a history entry `{route, params, scroll}` with a deep link:

```
#/home #/capture #/identify #/enc[/<mineral-id>] #/rocks[/<rock-id>] #/tree
#/search?q=… #/describe #/chat #/guided #/kit #/map #/mylib #/notebook
#/compare #/learn #/workspace #/tools #/fieldtests #/correct
#/profile #/signin #/signup #/reset #/settings #/privacy #/help #/start #/about
#/continue   (resolves the last meaningful route, lithos.nav.v1)
```

- Back (header arrow or phone button) and forward walk the stack, restoring
  mineral/rock/search params and scroll position. Legacy `#route` links parse.
- A non-home deep link seeds Home beneath it: back walks into the app, never
  out of it. Unknown links land on Home with an explanation.
- Transient photo screens (`result`, `rock`, `regions`, `save`) need in-memory
  state; a cold deep link lands on Capture with an explanation, not a dead screen.
- Guarded screens (`notebook`, `mylib`) go to sign-in with `returnTo` honoured
  after login. Password-reset links land on `#/reset` (tokens scrubbed first).
- Drawer menu and profile groups are stack entries: back closes them first;
  navigating from the drawer replaces the overlay entry.
- One label per route (`ROUTE_LABELS` + `TITLES` in `app/app.js`) drives
  `document.title`; the design agent should reuse the same table for menus so
  labels cannot drift between drawer, tabs, search and titles.
- Continue-where-you-left-off: last meaningful route+params persist in
  `lithos.nav.v1`; `#/continue` resolves it and `S.continueRoute` is exposed
  for the home continue card (features agent).

## Cross-surface links

- Landing → app deep links (`app/#/signin`, `app/#/profile`), encyclopedia,
  species, guide. App brand/drawer → landing. Encyclopedia/guide → landing + app.
- App "library" is the in-app encyclopedia (`#/enc`); the old `library` route
  redirected out to the static site mid-session and is now an alias for `enc`.
  The static encyclopedia remains the shareable/SEO copy of the same entries.
- Updates: one mechanism (`app/update.js`) for landing + app workers — waiting
  worker → refresh prompt → reload only on acceptance. Offline: root worker
  covers landing/enc/guide, app worker covers the app; both have bilingual
  offline fallbacks.

## Audit findings (orphans, dead ends, label drift)

Fixed in this branch:
- Back was one remembered route (`backRoute`), not a stack; most screens pushed
  no history at all (describe/chat/openMineral/openRock/save/result…).
- `library` label/route left the app for the static site while `enc` was the
  same content in-app — two names, two places.
- Notebook rows for mineral results were dead buttons (no type id stored).
- Gemini `enough`/`note`/checks were unreachable in the UI (schema mismatch).
- Sign-in from a guarded screen forgot where the person was going.
- Reset links had nowhere to land.

Still open (owner in brackets):
- Static encyclopedia/guide pages register the root worker directly without the
  update prompt, and their header/nav is generated separately from the app's —
  one shared chrome needs the encyclopedia generator updated [design/build].
- `test/index.html` is a stale in-browser harness referencing absent labelled
  images; superseded by `test/benchmark/` [eng: marked deprecated].
- In-app encyclopedia vs static encyclopedia duplication: long-term, one should
  generate from the other or deep-link entry-for-entry (`#/enc/<id>` ↔
  `/enc/m/<id>/`) [design + eng decision].
- Species index has no in-app route; universal search covers it, but a
  `#/species` deep link would complete the map [features].
- Workspace/learn/tools routes exist and deep-link, but their internal state
  (open workspace, quiz progress) is not in route params yet [features].
- Guest chat is wiped on leaving the chat screen by design (privacy); back into
  chat therefore starts empty for guests — labelled in the chat footer.
