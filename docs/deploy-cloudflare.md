# Deploying to Cloudflare

Status: **live** since 2026-12-22. The repository changes in section 1 are done. GitHub Pages was
dropped. The app is a static SPA/PWA, so it ships as **Workers static assets** (Cloudflare's
recommended path for static sites). No Worker code and no backend are involved.

## 1. Repository changes

1. **Base path:** build at the domain root. `BASE_PATH` stays unset, so Vite uses `/`.
2. **Add `wrangler.jsonc`** at the repo root:

   ```jsonc
   {
     "name": "po-pocket",
     "compatibility_date": "2026-12-01",
     "assets": {
       "directory": "./dist",
       "not_found_handling": "single-page-application",
     },
     "previews": {},
   }
   ```

   The empty `previews` block is required by `npx wrangler preview`, which Cloudflare runs for every
   branch except the production one.

3. **Add `public/_headers`** so updates to the service worker are picked up at once:

   ```
   /sw.js
     Cache-Control: no-cache
   /registerSW.js
     Cache-Control: no-cache
   /manifest.webmanifest
     Cache-Control: no-cache
   ```

4. **Remove `.github/workflows/deploy.yml`** (the GitHub Pages deploy). Keep `ci.yml`.
5. **Update links** in `README.md` (live demo, hero) and in `src/ui/pages/Settings.svelte` (footer
   link) to the new URL.
6. Add a decision entry in `docs/decisions.md`: Cloudflare instead of GitHub Pages, and why.

## 2. Cloudflare setup (dashboard, recommended)

1. **Workers & Pages → Create → Import a repository**, and pick this GitHub repo.
2. Fill in the build settings:
   - Build command: `npm ci && npm run build`
   - Deploy command: `npx wrangler deploy`
   - Production branch: `main`. Check it: Cloudflare seems to pick the repository's default branch,
     and if that is a working branch, every push to it goes live while `main` only gets a preview.
3. **Variables (build):** `VITE_GOOGLE_CLIENT_ID`, only once a Google OAuth client exists.
4. Deploy. The app is served at `https://po-pocket.<account>.workers.dev`.
5. Optional: under **Settings → Domains & Routes**, add a custom domain.

Alternative: deploy from GitHub Actions with `cloudflare/wrangler-action`, using the repo secrets
`CLOUDFLARE_API_TOKEN` (template "Edit Cloudflare Workers") and `CLOUDFLARE_ACCOUNT_ID`.

## 3. After the first deploy

- **Google OAuth client** (if Calendar is used): add the Cloudflare URL (and the custom domain) to
  **Authorized JavaScript origins** (no trailing slash) and to **Authorized redirect URIs** (with a
  trailing slash). Then set `VITE_GOOGLE_CLIENT_ID` as a build variable and redeploy.
- **Check:**
  - `/?demo=1` loads
  - a deep link like `/#/settings` works
  - the app is installable (manifest and service worker)
  - a reload works offline
- Regenerate screenshots if the UI changed: `node scripts/screenshots.cjs`.
