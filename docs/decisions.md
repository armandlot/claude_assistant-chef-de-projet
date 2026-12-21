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
