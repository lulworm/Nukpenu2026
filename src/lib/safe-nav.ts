/**
 * App Router + Turbopack can crash with
 * `Cannot read properties of null (reading 'enqueueModel')` when
 * `router.refresh()` / client state updates run during an in-flight RSC stream.
 *
 * Prefer soft UI updates. Only hard-reload when the screen must re-fetch server data.
 */
export function hardReloadSoon(delayMs = 150) {
  if (typeof window === "undefined") return;
  window.setTimeout(() => {
    window.location.reload();
  }, delayMs);
}
