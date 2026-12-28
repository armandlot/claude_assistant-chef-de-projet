# Decision log

Short ADR-style entries: the decision, the alternatives considered, and why.
Newest entries at the bottom. Each entry notes who drove it: **PO** (the human owner) or
**Claude** (proposed by Claude Code and accepted in review).

---

## 001. Svelte 5 + TypeScript + Vite

- **Decision (PO):** Svelte 5 with runes, TypeScript strict, Vite.
- **Alternatives:** Preact (React-like JSX, ~4 kB), React (heavier), vanilla TS.
- **Why:** Tiny runtime, compiled output, and runes give simple fine-grained reactivity without a
  state library. Good fit for a small mobile PWA. Vite is the default toolchain for Svelte.

## 002. No backend; static hosting on GitHub Pages

- **Decision (PO):** v1 is a static site. All data stays in the browser.
- **Alternatives:** A small serverless backend (Cloudflare Workers) for sync or token exchange.
- **Why:** Zero friction and privacy are core principles: no account, nothing to trust. It also makes
  the showcase free to host and trivially reviewable. Sync is on the roadmap.

## 003. IndexedDB via `idb` for storage

- **Decision (Claude):** IndexedDB through the `idb` wrapper (~1 kB).
- **Alternatives:** `localStorage` (synchronous, 5 MB, strings only); Dexie (more features, ~25 kB).
- **Why:** Structured data, async, larger quota, versioned migrations. `idb` adds typed promises
  without a heavy abstraction. Tests run against `fake-indexeddb`.

## 004. Separate demo database behind `?demo=1`

- **Decision (PO):** The live demo is the real app opened with `?demo=1`. It uses its own IndexedDB
  database (`po-pocket-demo`), seeded with a fictional day, plus a fake in-memory calendar.
- **Alternatives:** Seed the real database on first launch and let users clear it.
- **Why:** A recruiter link always shows a full day instantly, and a real user never finds fictional
  tasks mixed with theirs. Same code path, so the demo proves the real app.

## 005. Home-made i18n

- **Decision (Claude):** A ~40-line `t()` helper with typed dictionaries (`en.ts` is the source of
  truth, `fr.ts` must satisfy its type).
- **Alternatives:** `svelte-i18n`, `i18next`.
- **Why:** Two languages and simple strings do not justify a dependency. Type checking catches missing
  keys at build time.

## 006. Base path derived from the repository name

- **Decision (Claude):** `vite.config.ts` reads `BASE_PATH`; the deploy workflow sets it to
  `/${{ github.event.repository.name }}/`.
- **Alternatives:** Hard-coding `/po-pocket/`, or relative `./` paths.
- **Why:** The repo is being renamed to `po-pocket`; deriving the path means the deploy works before
  and after the rename. Absolute base keeps the service worker scope predictable.

## 007. PWA through `vite-plugin-pwa`

- **Decision (Claude):** Generated Workbox service worker, precached app shell, standalone manifest
  with maskable icon.
- **Alternatives:** Hand-written service worker.
- **Why:** Less code to get right, and the manifest is already what a future Android TWA wrapper
  (Bubblewrap) expects. Icons are generated from the SVG logo by `scripts/generate-icons.cjs`.

## 008. JSON export never contains the AI key

- **Decision (Claude):** Export includes tasks, task types and settings (including the private
  legend, which stays on the user's own device) but strips the AI API key. Import replaces all data
  and keeps the key already stored locally. The file is validated and versioned
  (`format: po-pocket-export`, `version`).
- **Alternatives:** Export everything; or encrypt the export.
- **Why:** Export files get emailed and dropped in shared drives. A leaked key costs money; re-pasting
  a key is cheap. Encryption would add friction for a v1 backup feature.

## 009. Bring-your-own-key AI, called directly from the browser

- **Decision (PO, design by Claude):** One `AiProvider` object per vendor (OpenAI, Anthropic,
  Gemini, Mistral) that only builds an HTTP request and extracts the answer; a single
  `suggestWithProvider` performs the call. The key lives in IndexedDB on this device. Without a key,
  a local heuristic produces suggestions labelled **Simulated**. There is no default key, no proxy and
  no fallback to the author's quota anywhere in the code.
- **Alternatives:** A serverless proxy holding a shared key (cost, abuse, privacy); vendor SDKs
  (heavier, some refuse to run in browsers without opt-in flags).
- **Why:** Zero infrastructure, the user controls cost and data, and adding a provider is one object.
  Input is one task, truncated (title + 500 chars of notes + type names), so each call costs a few
  hundred tokens.
- **CORS, checked from the build environment (Dec 2026) with real preflight requests:**
  Anthropic answers `access-control-allow-origin: *` and requires the
  `anthropic-dangerous-direct-browser-access: true` header (sent). Gemini allows the origin with the
  `x-goog-api-key` header (the key never goes in the URL). OpenAI and Mistral could not be probed
  from the sandbox (network policy); OpenAI is commonly used from browsers, Mistral is unconfirmed.
  The app reports a clear "blocked by the browser (CORS)" error if a call is refused.

## 010. AI suggestions are shown side by side, never applied silently

- **Decision (PO):** The form shows "What you wrote" next to "AI suggests" for title, type and
  priority, with per-field "Use" buttons and one-click "Use suggestion" / "Keep mine".
- **Why:** The user stays the author. It also makes the AI's value visible at a glance in the demo.

## 011. Voice dictation is opt-in and can be hidden forever

- **Decision (PO):** Web Speech API only. The microphone is visible but greyed out by default; any tap
  opens a consent dialog (enable / cancel / hide forever). A first-run dialog introduces it in the
  real app (not in the demo, which must open straight on the day). Unsupported browsers never see
  the button. Settings can turn it off or bring it back.
- **Alternatives:** On-device speech models (large download); no dictation.
- **Why:** In Chrome the browser streams audio to Google for transcription. That is a third party the
  user did not choose, so it needs explicit, informed consent, and a permanent "no".

## 012. Sheets are portalled to `<body>`, one stacking layer each

- **Decision (Claude):** Every bottom sheet is moved to `<body>` and wrapped in its own fixed layer;
  Escape closes only the topmost sheet.
- **Why:** The consent dialog opens from inside the task form. Rendered in place, it was clipped by the
  form sheet's transform and Escape closed both, losing the draft. Found while testing the flow in
  Chromium with Playwright.

## 013. Copy-paste review with the user's own AI ("handoff")

- **Decision (PO, design by Claude):** Besides the own-key API mode, the app writes a ready-made prompt
  for the AI the user already uses (any plan, free or paid). The user pastes it into that AI, then
  pastes the answer back. The prompt follows a fixed structure (role, context, instructions, answer
  format) and asks for one ```json block with short ids (`T1`, `T2`…). The app parses it, checks
  every proposed start time against the free slots and against the other proposals, and shows each
  task side by side. Nothing is applied or booked without a click. Two entry points: **Morning
  review** on Today (every task no AI has reviewed yet, at most 12) and, in the task form, a
  copy-paste review for one task. In the demo, a labelled sample answer shows the round trip.
- **Privacy (PO):** work meeting titles are included in clear. Personal slots and protected ranges
  only appear as "Busy (personal)": no code, no legend, no private label.
- **Scheduling:** the brief ruled out automatic AI placement in v1. Here the AI only _proposes_ a start
  time, and the user books each one. That keeps the spirit of the rule.
- **Data:** tasks get an optional `reviewedAt`, set when a real AI review (own key or copy-paste) is
  applied or explicitly kept. Optional field, so the export format stays at version 1.
- **Alternatives:** Only the own-key mode (needs a paid API account, which most people don't have);
  free-text answers (impossible to apply reliably).
- **Why:** No key and no cost, and it works with whatever LLM subscription the user has: a stronger
  model simply fills the optional `notes` and `summary` with more detail. The user sees exactly what
  leaves the app, because they paste it themselves.

## 014. Cloudflare Workers static assets instead of GitHub Pages

- **Decision (PO):** Host on Cloudflare (Workers static assets, Git-connected build), the PO's usual
  platform. This replaces the hosting part of decision 002 and makes decision 006 (base path from
  the repo name) unnecessary: the app is served at the domain root. The GitHub Pages workflow is
  removed; `ci.yml` still runs lint, type check, tests and build on every push.
- **Details:** `wrangler.jsonc` points at `./dist`. `public/_headers` sets no-cache on the service
  worker, `index.html` and the manifest, so a new deploy reaches installed PWAs on their next launch.
  `VITE_GOOGLE_CLIENT_ID` is a Cloudflare build variable.
- **Still true:** no backend. The Worker has no code; it only serves files.

## 015. Calendar errors carry a code and an actionable message

- **Decision (Claude):** `CalendarAuthError` carries a code (`expired`, `popup_blocked`,
  `popup_closed`, `denied`, `unreachable`) that the UI translates into a next step. An expired token
  disconnects the calendar, so "Sync with my calendar" comes back.
- **Why:** Google tokens last one hour and live only in memory (by design). Before the first real
  connection, a raw "popup_failed_to_open" would have left the user stuck.

## 016. Google sign-in by full-page redirect, not a popup

- **Decision (PO goal, design by Claude):** "Sync with my calendar" sends the user to Google's sign-in
  page (OAuth 2.0 for browser apps, `response_type=token`, scope `calendar.events`) and Google sends
  them back to the app root. At startup, before routing, the app reads the token from the URL
  fragment, checks the anti-forgery `state`, and cleans the address bar. The token stays in memory
  only. Only the random `state` value is kept in `sessionStorage` during the round trip. The Google
  Identity Services script is no longer loaded.
- **Alternatives:** The GIS popup token client (the first version). Popups are unreliable in installed
  PWAs, especially on phones, where the popup can open outside the app and never report back. A
  backend authorization-code flow would add a server and refresh tokens, which the brief rules out.
- **Why:** The goal is "on my phone, in the installed app, I sign in to Google and my slots appear".
  A redirect works the same in a tab and in a standalone PWA. Once Google remembers the consent, a
  new sync after the one-hour expiry is a quick round trip.
- **Requires:** the app URL, with a trailing slash, under **Authorized redirect URIs** of the OAuth
  client.
- **Tested:** end to end in Chromium against a fake Google endpoint (sign-in, return, events shown,
  booking written, no token left in the URL or in storage). Not yet tried on a real phone with a real
  Google account.

## 017. Google Calendar through the user's own Apps Script link

- **Decision (PO goal, design by Claude):** By default, each user connects their own Google account
  without anyone else's involvement. They paste a small generated script into Google Apps Script in
  their own account, deploy it as a web app ("Execute as: Me", "Who has access: Anyone"), and paste
  its URL into the app. The app generates a 128-bit key on the device and embeds it in the script.
  Every call carries the key, and the script refuses anything without it. The script reads the day,
  creates events tagged `po-pocket`, and deletes only tagged events. The URL and key are stored like
  the AI key: on the device, never exported. A "connection code" (URL plus `#key=…`) sets up another
  device in one paste.
- **Alternatives:**
  - An OAuth client owned by the app author (decision 016). Every user would depend on the author's
    Google Cloud project: test-user list (max 100) or Google verification. The PO rejected that.
  - Each user creating their own OAuth client. Needs a Cloud project, a consent screen and a test
    user: much longer and more error-prone than an Apps Script.
  - The calendar's secret iCal address. Read-only, so no booking. Google serves it without CORS
    headers, so a static app cannot read it without a proxy.
  - An API key. It only reads public calendars.
- **Trade-offs:** The link is a long-lived credential (the URL and key together). That is acceptable
  because it lives only on the user's device, is excluded from exports, and is revocable in Apps
  Script. Apps Script labels the permission as full calendar access; the script's code, which the
  user pastes and can read, limits what it actually does. Google Workspace admins can forbid
  "Anyone" web apps.
- **OAuth kept for self-hosters:** the redirect sign-in of decision 016 still works when a deployment
  sets `VITE_GOOGLE_CLIENT_ID`, shown as a secondary option.
- **Tested:** unit tests for the provider and URL/key parsing; the generated script run against fakes
  of `CalendarApp` and `ContentService`; the full flow in Chromium against a fake Apps Script
  endpoint (setup, connect, book, auto-reconnect on reload, second device by code, disconnect). Not
  yet tried against real Google Apps Script.

## 018. Half-hour slots with the break inside

- **Decision (PO):** Slots start on the hour or the half hour, and their length includes the break:
  30 = 25 + 5, 60 = 50 + 10, 90 = 75 + 15. Longer tasks are a chain of 75 + 15 blocks. Default types
  change with it: Quick win 30, Standard 60, Time-consuming 180 (two blocks).
- **Details (Claude):** The rule lives in `src/domain/rhythm.ts`. A long task stays **one** calendar
  event; its description lists the blocks. When no gap fits a long task, the picker offers one 90 min
  block. Older data is converted once: lengths are rounded up to 30 min, and the old 120 min default
  becomes 180. The export format moves to version 2; version 1 files are converted on import.
- **Cost:** gaps are trimmed to the half-hour grid, so a 20 min gap is no longer offered.
- **Why:** the PO wants the app to respect the "law of Illich" (past a threshold, more time yields
  less). Before this, a full day could be booked back to back with no break.

## 019. A top 3 every day

- **Decision (PO):** Today opens on at most three essential tasks (Pareto). The copy-paste prompt now
  asks the user's own AI to choose them, and the user confirms. The app can also pick from the
  Eisenhower priorities, and a star on each task changes the choice by hand.
- **Details (Claude):** `Task.topDate` holds the day, so the choice expires by itself. Finished
  essentials stay visible. Once a top 3 is chosen, the other tasks are folded. The prompt now
  includes every open task (at most 20), with already reviewed ones marked to stay unchanged.

## 020. The recommended slot is the one that breaks up the day the least

- **Decision (PO):** The slot picker recommends one slot first (Carlson: interrupted work takes
  longer), and quick tasks can be booked back to back in one block, up to three at a time.
- **Details (Claude):** `bestSlot` prefers a slot that fills its gap, then one that touches an edge.
  Tasks the user dreads (feeling 4 or 5) are recommended as early as possible instead. It is still
  only a recommendation: nothing is booked without a tap.

## 021. A simple Pomodoro, startable from a task

- **Decision (PO):** Four settings (focus, break, long break, sessions before a long break) and a
  start button. Each task also has a start button that runs the timer for it and opens the Focus page.
- **Details (Claude):** Pure state machine in `src/domain/pomodoro.ts`, based on end times, so it
  survives a reload or a sleeping phone. Breaks start by themselves; focus sessions wait for a tap.
  The screen is kept on when the browser allows it. The timer stays on its task through the breaks,
  asks at each break whether the task is done, and stops when it is ticked there. Starting another
  task begins a full session. The time spent is not recorded.
- **Limit:** a web app without a server cannot ring reliably once the phone is locked or the app is
  suspended. The page says so.

## 022. Optional feeling on a task

- **Decision (PO):** An optional slider in the task form, from "looking forward to it" to "dreading
  it" (Fraisse: time feels longer on an unpleasant task).
- **Details (Claude):** Unset by default. Used to recommend a slot, and included in the copy-paste
  prompt. It is never written to the calendar.

## 023. Google Tasks as a sync on top of the local store

- **Decision (PO goal, design by Claude):** Two-way sync with one dedicated "PO Pocket" list, through
  the user's Apps Script link, off by default. The script finds the list by name on every call, so
  it cannot touch another list.
- **Details:** Tasks stay in IndexedDB, and sync is a three-way merge against the values both sides
  last agreed on. It is not a `TaskConnector` store: that would make the app depend on the network,
  and Google Tasks has no field for type, priority or feeling. When in doubt nothing is deleted: only
  an explicit deletion in Google removes a local task. `Task.updatedAt` settles same-field conflicts.
  It is optional, so the export stays at version 2. An import never turns the sync on.
- **Alternatives:** One-way import (ticking a task here would not tick it in Google); hiding the
  missing fields in the Google notes (visible clutter that users could break).
- **Cost:** existing calendar users who want it must update their script, add the Google Tasks
  service and publish a new version. The calendar alone keeps working with the old script.
- **Tested:** the generated script against an in-memory Google account, in unit tests and in a
  browser. Not yet with a real Google Tasks account.
