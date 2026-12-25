import { useSyncExternalStore } from 'react';
import { isNetworkError } from './connectivity';
import { request, setServiceToken } from './client';

// What lets a screen (/screen) load protected overlays: a short-lived token
// the API signs for the overlays of the last map view an operator sent, which
// the tile server takes instead of a user's. It is a screen's only credential
// outside the API. A signed-in user has no grant and uses their own token.

export const overlayTokenPath = '/api/v1/screen/overlay-token';

// Both null while no overlay was sent, or its sender may no longer see any.
type OverlayToken = { token: string | null; expires_at: string | null };

// Renewed this long before it expires, so a tile request in flight still has
// a valid one.
export const renewBefore = 2 * 60_000;
const retryAfter = 30_000;

export function createOverlayGrant(
  load: () => Promise<OverlayToken> = () => request<OverlayToken>(overlayTokenPath),
) {
  // The overlay IDs sent; null when this is not a screen, or it is not linked.
  let ids: readonly string[] | null = null;
  let sentAt = '';
  let token: string | null = null;
  let expiresAt = 0;
  // Whether what is loaded with the grant has to load again once a token is
  // there.
  let outdated = false;
  // Changes with what is granted: a late answer for the grant before is
  // dropped.
  let generation = 0;
  let inflight: Promise<void> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();
  let onRenewed: () => void = () => {};

  const schedule = (ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => void renew().catch(() => {}), Math.max(ms, 0));
  };

  function renew(): Promise<void> {
    if (!ids || ids.length === 0) return Promise.resolve();
    if (inflight) return inflight;
    const mine = generation;
    const p = load()
      .then(
        (t) => {
          if (generation !== mine) return;
          // What waited for the first token (usable) goes on by itself.
          const reload = token !== null || outdated;
          outdated = false;
          token = t.token;
          expiresAt = t.expires_at === null ? 0 : Date.parse(t.expires_at);
          if (token !== null) schedule(Math.max(expiresAt - Date.now() - renewBefore, retryAfter));
          if (reload) onRenewed();
        },
        (err: unknown) => {
          if (generation === mine) {
            outdated = true;
            schedule(retryAfter);
          }
          throw err;
        },
      )
      .finally(() => {
        if (inflight === p) inflight = null;
      });
    inflight = p;
    return p;
  }

  const fresh = () => token !== null && Date.now() < expiresAt;

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    // Names the granted overlays, for keys of what depends on them.
    key: () => (ids === null ? null : ids.join(',')),
    // The overlays of the map view sent at `at`; null without a link. Sent
    // again it may be someone else's, who sees other overlays.
    set(next: readonly string[] | null, at = '') {
      const sorted = next && [...new Set(next)].sort();
      const sameIds = sorted?.join() === ids?.join() && (sorted === null) === (ids === null);
      if (at === sentAt && sameIds) return;
      generation++;
      clearTimeout(timer);
      inflight = null;
      ids = sorted;
      sentAt = at;
      token = null;
      expiresAt = 0;
      // With other overlays the key changes, which loads by itself.
      outdated = sameIds;
      listeners.forEach((l) => l());
      if (ids && ids.length > 0) void renew().catch(() => {});
    },
    // Called when a token was replaced or came late: the list of maps may have
    // changed with it.
    onRenewed(f: () => void) {
      onRenewed = f;
    },
    current: () => (fresh() ? token : null),
    refresh: async () => {
      if (fresh()) return;
      try {
        await renew();
      } catch (err) {
        // The request that needed it reports the tile server's own answer.
        if (!isNetworkError(err)) console.warn('Overlay token', err);
      }
    },
    // Whether the tile server can be asked. Rejects while that is not known.
    async usable(): Promise<boolean> {
      if (!fresh()) await renew();
      return fresh();
    },
  };
}

export const overlayGrant = createOverlayGrant();

// Called once by the screen, before its first request to the tile server.
export const installOverlayGrant = () =>
  setServiceToken({ current: overlayGrant.current, refresh: overlayGrant.refresh });

export const useOverlayGrant = () => useSyncExternalStore(overlayGrant.subscribe, overlayGrant.key);
