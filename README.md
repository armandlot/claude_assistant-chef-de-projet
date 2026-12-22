# PO Pocket

**A pocket daily planner for Product Owners: your to-do list and your meetings in one view, with time booked for tasks and personal time protected.**

**▶ [Open the live demo](https://po-pocket.workers.dev/?demo=1)**: no sign-in, no key, fictional data. It loads in seconds.

![PO Pocket: the day at a glance, booking a slot, protected time with coded personal slots, and AI suggestions side by side](docs/screenshots/hero.png)

---

## Why

In small teams the Product Owner becomes a _product builder_: refining, writing, checking and
shipping between meetings. The work happens in the gaps between meetings, and those gaps are
usually lost. PO Pocket is the morning ritual. You open it before your first meeting, see the day,
and book the important tasks into the free slots yourself. Lunch and sport stay protected.

## Features

|                                        |                                                                                                                                                                                                                                                                                                             |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Light task capture**                 | A title is the only thing you type. A **type** sets the duration (Quick win 15 min … Time-consuming 2 h), due-date shortcuts handle the date, and two toggles (**Important**, **Urgent**) give an Eisenhower quadrant: _Do first · Plan · Delegate · Drop_.                                                 |
| **Today view**                         | Tasks sorted by quadrant, then by due date, each with its duration. Overdue tasks stay visible.                                                                                                                                                                                                             |
| **Calendar sync (optional)**           | **Sync with my calendar** reads the day from Google Calendar, shows meetings and free slots, and books a task into a slot with one tap. Free slots honour a **buffer after each meeting** and **protected ranges** that recur by weekday.                                                                   |
| **Coded personal slots**               | Shared work calendars only ever see `Busy · P1`. The meaning ("Padel") lives in a private legend on your device and is never sent.                                                                                                                                                                          |
| **AI review, bring your own key**      | OpenAI, Anthropic, Gemini or Mistral. On demand, for one task, the AI proposes a clearer title, a type and a priority. **What you wrote and what the AI suggests sit side by side**, and you pick. Without a key, a clearly labelled **simulated** mode shows the flow.                                     |
| **Copy-paste review with your own AI** | No key at all. **Morning review** prepares a ready-made prompt with your unreviewed tasks, meetings and free slots for ChatGPT, Claude, Gemini or Le Chat. Paste the answer back, then accept titles, types, priorities and proposed slots one by one. Free or paid, it works with the AI you already have. |
| **Voice dictation (opt-in)**           | Greyed out until you agree. A consent dialog explains where your voice goes. You can hide the microphone for good.                                                                                                                                                                                          |
| **Yours, locally**                     | No account, no backend. JSON export/import, and "delete all my data".                                                                                                                                                                                                                                       |
| **Installable PWA**                    | Works offline. English and French.                                                                                                                                                                                                                                                                          |

## Try it with your own AI key (2 minutes)

1. Open the [demo](https://po-pocket.workers.dev/?demo=1), then **Settings → AI assistant**.
2. Pick a provider and get a key:

| Provider                      | Where                                                                              | Steps                                                                          |
| ----------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| **Google Gemini** (free tier) | [aistudio.google.com/apikey](https://aistudio.google.com/apikey)                   | Sign in with Google → **Create API key** → copy.                               |
| **Anthropic**                 | [console.anthropic.com/settings/keys](https://console.anthropic.com/settings/keys) | Add a few dollars of credit and a spend limit → **Create key** → copy.         |
| **OpenAI**                    | [platform.openai.com/api-keys](https://platform.openai.com/api-keys)               | Add prepaid credit and a low monthly limit → **Create new secret key** → copy. |
| **Mistral AI**                | [console.mistral.ai/api-keys](https://console.mistral.ai/api-keys)                 | Choose a plan (a free "Experiment" plan exists) → **Create new key** → copy.   |

3. Paste the key, tap **+**, write a rough task ("need to check the roadmap slides w/ design asap"),
   then tap **✨ Review with AI**.
4. When you are done, tap **Remove key**.

Each review sends only that task's title, at most 500 characters of its notes, and the names of your
task types. That is a few hundred tokens.

**Browser and CORS notes.**

- **Anthropic** needs the `anthropic-dangerous-direct-browser-access: true` header for calls from a
  web page. The app sends it.
- **Gemini** gets the key in the `x-goog-api-key` header, never in the URL.
- On Gemini's free tier, Google may use prompts to improve its products.
- If a provider's API refuses calls from a browser, the app reports it as a CORS block. It does not
  silently fall back. See [decision 009](docs/decisions.md#009-bring-your-own-key-ai-called-directly-from-the-browser)
  for what was checked.

## Privacy and data

- **Everything stays in your browser** (IndexedDB). There is no server and no analytics.
- **Nothing is sent anywhere unless you enable the feature that sends it:**

  | Feature           | What leaves the device                                                                                                                                 | To whom                                                     |
  | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- |
  | Calendar sync     | Calendar read requests, and events you book                                                                                                            | Google Calendar API, with a short-lived token you grant     |
  | AI review         | The task you are reviewing (title, truncated notes, type names)                                                                                        | Only the provider you chose, with your key                  |
  | Copy-paste review | Nothing by itself. You copy the prompt (tasks, work meeting titles, free slots; personal time only as "Busy (personal)") and paste it where you choose | The AI you paste it into                                    |
  | Dictation         | Your voice, streamed by the **browser**                                                                                                                | Usually Google's speech service (Chrome); varies by browser |

- **AI key:** stored only in this browser and sent only to the provider you chose. Anyone with access
  to this browser profile can read it, so use a key with a low spending limit. JSON exports never
  contain it. **There is no author key and no fallback quota. Ever.**
- **Google Calendar:** the `calendar.events` scope only. You sign in on Google's own page and come
  back to the app with an access token. The token is read from the address, removed from it at
  once, and kept in memory. It expires within the hour. There is no refresh token and no stored
  identity. Disconnecting revokes it.
- **Private codes:** the legend stays on the device. Calendar events get `Busy · <code>` and nothing
  else. Unit tests check that the meaning never appears in what is sent.
- **Dictation:** off by default. The consent dialog says plainly that the browser sends audio to its
  speech service and needs a connection. You can choose "Hide the microphone forever".
- **Delete all my data** in Settings wipes the local database.

## Architecture

```
src/
  domain/      Pure TypeScript, no browser APIs: Eisenhower, sorting, free-slot computation, coded labels
  storage/     IndexedDB (idb): repo, versioned JSON export/import, demo/real database switch
  calendar/    CalendarProvider interface → Google (GIS + REST), Demo (in-browser)
  ai/          AiProvider interface → OpenAI, Anthropic, Gemini, Mistral; prompt; simulated mode
  connectors/  TaskConnector interface → built-in store (Todoist, Google Tasks, Notion: coming soon)
  speech/      Web Speech API wrapper
  demo/        Seed for the fictional day
  i18n/        Typed en/fr dictionaries
  ui/          Svelte 5 (runes): pages, components, one reactive app state
```

- **Stack:** Svelte 5, TypeScript (strict), Vite, `vite-plugin-pwa`, `idb`. Vitest, ESLint, Prettier
  and `svelte-check` run in CI.
- **Pluggable everything:** calendars, AI providers and task sources are interfaces. Outlook, a new LLM
  or Todoist each means one new implementation, with no UI rewrite.
- **The demo is the real app:** `?demo=1` opens a separate database seeded with a fictional day and an
  in-browser calendar. Same code path, and your real data is never mixed with it.
- **Ready for a TWA:** standalone manifest, maskable icon, offline shell. It can be wrapped for
  Android later (Bubblewrap).

Every non-obvious choice is recorded in **[docs/decisions.md](docs/decisions.md)**.

## Run, test, deploy

```bash
npm install
```

```bash
npm run dev          # http://localhost:5173  (add ?demo=1 for the demo)
```

```bash
npm run verify       # lint + type check + unit tests + production build
```

- **Tests:** `npm test` runs the Vitest unit tests: scheduling (buffers, overlaps, weekday-protected
  ranges, edges of the day), sorting, labels, storage, export/import, providers with a mocked
  `fetch`, demo seed and dictionaries.
- **Deploy:** Cloudflare Workers static assets (`wrangler.jsonc`). Cloudflare's Git integration
  builds `main` with `npm ci && npm run build`, then runs `npx wrangler deploy`. Details are in
  [docs/deploy-cloudflare.md](docs/deploy-cloudflare.md).
- **Screenshots:** `npm run build && npm run preview`, then `node scripts/screenshots.cjs`.

### Google Calendar setup (optional)

The live demo uses a simulated calendar. To connect a real Google Calendar on your own deployment:

1. In [Google Cloud Console](https://console.cloud.google.com/), create a project and **enable the
   Google Calendar API**.
2. **Google Auth Platform → Branding / Audience** (the OAuth consent screen): choose **External**, keep
   the app in **Testing**, and add yourself (and any testers) as **test users**.
3. Under **Data access**, add the scope `https://www.googleapis.com/auth/calendar.events`.
4. **Clients → Create client → Web application.** Add your deployed URL exactly as the browser shows
   it (e.g. `https://po-pocket.<account>.workers.dev`):
   - **Authorized JavaScript origins:** `https://po-pocket.<account>.workers.dev` (no trailing slash)
     and `http://localhost:5173`.
   - **Authorized redirect URIs:** the same URLs **with** a trailing slash,
     `https://po-pocket.<account>.workers.dev/` and `http://localhost:5173/`.

   Sign-in is a full-page redirect, not a popup, so it works the same in a browser tab and in the
   app installed on a phone.

5. Copy the **client ID**. It is public by design, not a secret.
   - **Local:** put it in `.env.local` as `VITE_GOOGLE_CLIENT_ID=...` (see `.env.example`).
   - **Cloudflare:** in the Worker, open **Settings → Build → Variables and secrets** and add
     `VITE_GOOGLE_CLIENT_ID` as a **build** variable (it is baked in at build time), then redeploy.

> **Heads-up:** `calendar.events` is a **sensitive** scope. While the app is unverified, Google shows
> an "unverified app" warning, and only listed test users (up to 100) can connect. Public use requires
> Google's verification. Without a client ID, the app hides the Google option and keeps working.

## Roadmap

- Cross-device sync through the user's own Google Drive app-data folder (still no backend)
- Outlook calendar provider
- Real task connectors: Todoist, Google Tasks, Notion
- AI-assisted scheduling proposals (still confirmed by the user)
- Local or on-device models for AI review
- Android TWA wrapper
- Meeting notes, sprint preparation, weekly review
- Optional Google sign-in or accounts, only if sync needs them

## Built with Claude Code

This project was built with [Claude Code](https://claude.com/claude-code) as a pair, working from a
written brief.

- **How it was guided.** The product brief is in [docs/brief.md](docs/brief.md): goals, principles,
  scope, privacy rules and a definition of done. Claude Code started in plan mode, proposed an
  architecture and milestones, and asked blocking questions before writing code. The product owner
  chose:
  - Svelte 5
  - a `?demo=1` demo isolated from real data
  - the repository name
  - the MIT license
- **What Claude Code generated.**
  - The code, unit tests, CI/CD workflows and PWA setup
  - The demo dataset and the screenshots (produced with Playwright from the demo)
  - This README, [`CLAUDE.md`](CLAUDE.md) (repository conventions and privacy invariants) and the
    decision log
- **How it was checked.**
  - Each milestone ran lint, type check, tests and build.
  - The main flows were driven in a real Chromium: demo, booking, simulated AI, the mic consent
    flow, offline reload.
  - Browser testing caught a real bug: dialogs stacking inside the task form (decision 012).
  - CORS support was checked with live preflight requests rather than assumed (decision 009).
- **What the product owner decided.** Every entry in [docs/decisions.md](docs/decisions.md) is marked
  **PO** (decided by the product owner) or **Claude** (proposed by Claude Code and accepted in
  review).

<!-- Product owner: add here, in your own words, what you reviewed, changed or rejected. -->

## License

[MIT](LICENSE)
