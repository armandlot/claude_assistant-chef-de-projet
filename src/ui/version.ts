/** This build, as baked in at build time. */
export const CURRENT_BUILD = {
  version: __APP_VERSION__,
  commit: __APP_COMMIT__,
  builtAt: __APP_BUILT_AT__,
};

export type Build = typeof CURRENT_BUILD;

export type UpdateCheck =
  { kind: 'up-to-date' } | { kind: 'available'; latest: Build } | { kind: 'offline' };

/**
 * Asks the server which build it serves now (`/version.json`, never cached) and compares it with
 * the one running. Also asks the service worker to fetch the new version in the background.
 */
export async function checkForUpdate(fetchFn: typeof fetch = fetch): Promise<UpdateCheck> {
  try {
    const res = await fetchFn(`${import.meta.env.BASE_URL}version.json`, { cache: 'no-store' });
    if (!res.ok) return { kind: 'offline' };
    const latest = (await res.json()) as Build;
    if (latest.commit === CURRENT_BUILD.commit) return { kind: 'up-to-date' };
    void navigator.serviceWorker?.getRegistration().then((r) => r?.update());
    return { kind: 'available', latest };
  } catch {
    return { kind: 'offline' };
  }
}

/** Gets the new version: updates the service worker, then reloads. */
export async function applyUpdate(): Promise<void> {
  const reg = await navigator.serviceWorker?.getRegistration();
  await reg?.update().catch(() => {});
  window.location.reload();
}
