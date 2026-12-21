# Prompt for Claude Code: "PO Pocket", a daily planner for Product Owners

## 0. How to work with me

Start in plan mode. Read this whole brief, then propose an architecture and a milestone plan, and ask me any blocking questions before coding. Work in small, meaningful commits. Keep a `docs/decisions.md` log (short ADR style: decision, alternatives, why) and a `CLAUDE.md` at the repo root describing conventions. Both are part of the showcase.

## 1. Context and goal

I am a Product Owner moving towards an AI-specialised PO role. In teams with fewer developers, the PO becomes a "product builder". This app is a pocket daily assistant for that PO: it merges a to-do list with the day's meetings, and helps book time slots to do the tasks between meetings, while protecting personal time (lunch, padel, running).

This is also a public GitHub **showcase** for recruiters. A recruiter must open a link and understand the app in under 30 seconds, without logging in or giving any personal data, and must clearly see what was built with Claude Code.

## 2. Core principles

- **Zero friction first.** The app works immediately, with no sign-in, no key, no permission prompt. Every extra capability is unlocked on demand by the user: calendar, AI key, microphone.
- **Local-first and private.** No backend in v1. All data stays in the browser. Nothing is sent anywhere unless the user explicitly enables a feature, and each such feature explains where the data goes.
- **Static hosting.** Must deploy on GitHub Pages (GitHub Actions workflow included).
- **Mobile-first installable PWA** (manifest, service worker, offline for the core features). Structure it so that it can later be wrapped as an Android TWA. The TWA itself is out of scope for now.
- **Simple UI.** Task creation must stay very light so users are never lost.

## 3. Stack

TypeScript, Vite, and a light component framework of your choice (Preact or Svelte are good candidates). IndexedDB or localStorage for data. Justify your choices in `docs/decisions.md`. Add unit tests for the scheduling logic and a lint and CI pipeline. The UI is in English by default and i18n-ready, with French as a second language.

## 4. Features for v1

### 4.1 Tasks (internal to-do, stored locally)

Fields:

- title (required)
- description (optional, free text; links and references to external documents are welcome)
- **type** (required, chosen at creation)
- due date: the date by which the task absolutely must be done (key field)
- start date (optional)
- importance, via a very simple Eisenhower matrix: two toggles, "Important" and "Urgent", mapped to four quadrants with their rule: Do first / Plan / Delegate / Drop. Show the resulting quadrant label discreetly.

Task types (editable in settings, each with a **default slot duration** so the user never has to type a duration). Proposed defaults:

- Quick win (15 min)
- Standard task (45 min)
- Big task (90 min)
- Time-consuming (120 min)
- Team project (60 min)
- Needs peer check (30 min)

Provide JSON export and import of all data, since v1 has no sync.

### 4.2 Today view (the morning ritual)

The PO opens the app before their first meeting, reviews the day, and **places slots themselves** (no automatic placement in v1, no AI scheduling).

- Without a connected calendar: show an ordered list of the day's tasks, sorted by Eisenhower quadrant then due date, each with its estimated duration from its type. Nothing else is required.
- With a connected calendar: show meetings and tasks together, propose free slots, and let the user tap to book one.
- A button at the bottom, "Sync with my calendar", is the only entry point to the calendar connection.

### 4.3 Settings page

All configurable by the user, simply:

- default slot duration
- safety buffer after each meeting (e.g. 10 min)
- protected time ranges (e.g. lunch 12:00 to 14:00), with a recurrence by weekday
- task types and their durations
- task connector selection (see 4.7)
- calendar connection
- AI provider and key
- microphone
- private code legend (see 4.5)
- language, data export and import, and "delete all my data"

### 4.4 Google Calendar (optional, on demand)

- Google Calendar only in v1 (Outlook later, so abstract it behind a calendar provider interface).
- Use Google Identity Services in the browser with a minimal scope. Keep the access token **short-lived and in memory only**. Call the Calendar API directly from the browser. No server, no account system, no user identity stored, no refresh token.
- Read the day's events and compute free slots by honouring buffers and protected ranges. Write the chosen slot **directly** into the calendar.
- The OAuth client ID is configurable via an environment variable. In the README, explain how to create one, and note that the Calendar scope is "sensitive": an unverified app shows a warning and is limited to test users.

### 4.5 Coded labels for personal slots

Work calendars are often shared. Personal slots (padel, running, etc.) must **never** appear with their real label in the calendar. The user defines a private legend in settings (e.g. code "P1" = padel), and the calendar event only gets the code, with neutral wording. The legend never leaves the device and is never written to the calendar.

### 4.6 AI review of tasks (bring your own key)

- Each user plugs in their own key. Providers: OpenAI, Anthropic, Google Gemini, Mistral. Make the provider layer pluggable.
- The key is stored only in the user's browser, never sent anywhere except directly to the chosen provider. Add a clear warning. Check each provider's browser CORS support and document any required header or limitation.
- When a key is present, on task creation the AI reads what the user wrote and proposes a clearer title, a type, and an importance and urgency. The UI shows **both versions side by side** (what I wrote, what the AI suggests) and the user picks with one click. The user's text is never overwritten silently.
- The AI runs only on demand, on one task at a time, with short input, to keep token use low.
- **No fallback on the author's own quota or key. Ever.**
- Without a key, the app stays in demo mode, with canned suggestions clearly labelled as simulated.
- Add a very short, very simple step-by-step tutorial for getting a key from each provider, both in the app and in the README, so a recruiter can try it with their own AI access in a couple of minutes.

### 4.7 Task connectors (architecture only)

Design a connector interface so external task apps can be plugged in later (Todoist, Google Tasks, Notion). In v1 only the internal store is implemented. The settings page shows the connector picker with the others marked "coming soon".

### 4.8 Voice dictation (opt-in)

- Use the browser Web Speech API to dictate titles and descriptions.
- Off by default. The microphone button is visible but greyed out. Clicking it, at any time, opens a consent dialog explaining that the voice is sent to Google's servers by the browser and requires a connection, with buttons to enable it, cancel, or "hide the microphone forever". A first-run dialog introduces it too.
- After consent the mic works. "Hide forever" removes it from the UI and never asks again. Settings can re-enable it.
- Mention it in the README privacy section. Fall back gracefully if the API is unsupported.

## 5. Demo and showcase

- **Static live demo** with fictional data (a typical day: meetings, tasks, protected lunch slot), no login, no key, with a visible "demo" banner and a reset button. It must demonstrate the main flow in seconds.
- The demo can be the app itself running on a seeded dataset, so the code is shared.
- **README in English, well written**, with: a one-line pitch, a link to the live demo, screenshots or a short GIF, features, a "try it with your own AI key" mini-tutorial, a privacy and data section, architecture overview, how to run, test and deploy, a roadmap, and a **"Built with Claude Code"** section (what Claude Code generated, how I guided it, what I reviewed and decided myself, link to `docs/decisions.md`).
- License file and clean repo hygiene.

## 6. Out of scope for v1 (put in the roadmap)

Google sign-in for identity or accounts, any backend or Cloudflare, cross-device sync (idea: the app-data folder of the user's own Google Drive), local in-browser or on-device models, AI-driven automatic scheduling, Outlook, real third-party task connectors, native Android TWA wrapper, meeting notes, sprint preparation and weekly reviews.

## 7. Definition of done

- Opens and is fully usable with zero setup.
- Core flow works: create task, see today's sorted list, (optionally) connect calendar, book a slot with protected ranges and coded labels.
- AI side-by-side suggestion works with at least two providers, and demo mode works without a key.
- Mic consent flow works as specified.
- Installable PWA, deployed on GitHub Pages, tests and CI green, README complete.
