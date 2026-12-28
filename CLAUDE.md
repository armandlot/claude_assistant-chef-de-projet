# CLAUDE.md

Guidance for Claude Code (and humans) working in this repository.

## What this is

PO Pocket: a mobile-first, local-first PWA that merges a Product Owner's to-do list with the day's
meetings and helps book task slots between meetings while protecting personal time.
Static hosting only (Cloudflare Workers static assets). No backend, no accounts. See `README.md` for the product view and
`docs/decisions.md` for why things are the way they are.

## Commands

- `npm run dev`: dev server. Add `?demo=1` to the URL for the seeded demo.
- `npm test`: Vitest unit tests (domain logic, storage, providers with mocked `fetch`).
- `npm run lint`: ESLint + Prettier check. `npm run format` fixes formatting.
- `npm run check`: `svelte-check` (TypeScript across `.ts` and `.svelte`).
- `npm run build`: production build into `dist/`, served at the domain root by Cloudflare.

Run `lint`, `check`, `test` and `build` before every commit. CI runs the same four.

## Layout and rules

- `src/domain/`: pure TypeScript, **no imports from UI, storage or browser APIs**. All scheduling,
  sorting and labelling logic lives here and is unit-tested next to the code (`*.test.ts`).
- `src/storage/`: IndexedDB via `idb`. The only module that touches persistence. Schema changes go
  through a versioned upgrade in `db.ts` and a bump of the export format if exported data changes.
- `src/calendar/`, `src/ai/`, `src/connectors/tasks/`: each is an interface plus implementations.
  New providers implement the interface and register in the module's registry. UI never calls a
  provider's HTTP API directly.
- `src/ui/`: Svelte 5 components using runes (`$state`, `$derived`, `$props`). Shared reactive
  state lives in `src/ui/state/*.svelte.ts`.
- `src/i18n/`: every user-visible string goes through `t('key')`. Add keys to `en.ts` first; the
  `fr.ts` dictionary is typed against it, so a missing translation fails `npm run check`.

## Privacy invariants (do not break)

- Nothing leaves the browser unless the user enabled the feature that sends it.
- No author-owned API key, OAuth secret or fallback quota anywhere in the code. Ever.
- Google Calendar goes through the user's own Apps Script link (`src/calendar/appsScript.ts`). Its
  URL and key are credentials: stored on the device only, never exported, never logged. The script
  must only ever delete events tagged by the app.
- Google Tasks sync (`src/connectors/tasks/googleTasks.ts`) uses the same link, is off by default and
  only ever touches the list named "PO Pocket". When in doubt it deletes nothing. An import never
  turns it on.
- Google OAuth access tokens (optional self-hosted path) stay in memory only; never persist them,
  never request a refresh token.
- The private code legend (personal slot labels) is never sent over the network. Calendar events
  for personal slots carry only the code and neutral wording (see `src/domain/labels.ts`).
- The AI never overwrites user text: suggestions are shown side by side and applied on click.
- Voice dictation stays off until the user consents in the dialog.

## Conventions

- TypeScript strict, `noUncheckedIndexedAccess`. Prefer plain functions and data over classes,
  except for provider implementations.
- Times inside a day are integer **minutes since local midnight**; dates are `YYYY-MM-DD` strings.
  Convert to `Date` only at the edges (calendar API, display).
- Small, focused commits with imperative messages. Record any non-obvious choice as a new entry in
  `docs/decisions.md` (decision, alternatives, why).
- Code, comments and docs in English. UI in English by default, French as second language.
