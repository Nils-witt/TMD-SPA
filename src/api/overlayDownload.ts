import { useEffect, useSyncExternalStore } from 'react';
import { cacheStorageAvailable, overlayCacheName } from './mapCaches';
import { refreshStorage } from './storageEstimate';
import { overlayFileUrl as fileUrl, type OverlayVersion, tilesAuth } from './maps';

// Downloads every tile of an overlay's current version into its cache
// (mapCaches.ts), so the map shows it offline where nobody looked before.
// The version's index.json, which the tile server writes on upload, lists
// the tiles; stored in the cache too, it tells later how complete the cache
// is without asking the tile server.

export type OverlayDownloadState =
  | { status: 'unknown' }
  | { status: 'none' }
  | { status: 'downloading'; done: number; total: number }
  | { status: 'partial'; cached: number; total: number }
  | { status: 'done'; total: number }
  | { status: 'error'; message: string };

type TileIndex = { tiles: { z: number; x: number; y: number }[] };

// As many as a browser opens to one host anyway.
const concurrency = 6;
const indexTimeout = 30_000;

const unknown: OverlayDownloadState = { status: 'unknown' };
const states = new Map<string, OverlayDownloadState>();
const listeners = new Set<() => void>();

const keyOf = (o: OverlayVersion) => overlayCacheName(o.id, o.version);

function setState(key: string, state: OverlayDownloadState) {
  states.set(key, state);
  for (const l of listeners) l();
}

async function tileFetch(url: string, signal?: AbortSignal): Promise<Response> {
  const { credentials, headers } = await tilesAuth();
  return fetch(url, { credentials, headers, signal });
}

const isTile = (r: Request) => r.url.endsWith('.png');

// How much of the version is in its cache. Without its index.json it was
// never downloaded: the tiles the map loaded alone do not count.
export async function readOverlayDownload(o: OverlayVersion): Promise<OverlayDownloadState> {
  const indexUrl = fileUrl(o, 'index.json');
  if (!cacheStorageAvailable() || indexUrl === null) return { status: 'none' };
  const name = keyOf(o);
  if (!(await caches.has(name))) return { status: 'none' };
  const cache = await caches.open(name);
  const index = await cache.match(indexUrl, { ignoreVary: true });
  if (!index) return { status: 'none' };
  const total = ((await index.json()) as TileIndex).tiles.length;
  const cached = (await cache.keys()).filter(isTile).length;
  return cached >= total ? { status: 'done', total } : { status: 'partial', cached, total };
}

// Fetches the tiles the cache lacks, so a retry only fetches what failed.
// Resolves when done; the outcome is in the state.
export async function downloadOverlay(o: OverlayVersion): Promise<void> {
  const key = keyOf(o);
  if (states.get(key)?.status === 'downloading') return;
  const indexUrl = fileUrl(o, 'index.json');
  if (!cacheStorageAvailable() || indexUrl === null) {
    setState(key, { status: 'error', message: 'not available in this browser' });
    return;
  }
  setState(key, { status: 'downloading', done: 0, total: 0 });
  try {
    const res = await tileFetch(indexUrl, AbortSignal.timeout(indexTimeout));
    if (!res.ok) throw new Error(`the tile server answered ${res.status}`);
    const cache = await caches.open(key);
    // Stored first, so a download cut short counts as partial.
    await cache.put(indexUrl, res.clone());
    const { tiles } = (await res.json()) as TileIndex;
    const have = new Set((await cache.keys()).filter(isTile).map((r) => r.url));
    const missing = tiles
      .map((t) => fileUrl(o, `${t.z}/${t.x}/${t.y}.png`) ?? '')
      .filter((url) => url !== '' && !have.has(url));

    const total = tiles.length;
    let done = total - missing.length;
    let failed = 0;
    let refused: number | null = null;
    let next = 0;
    let shownPercent = -1;
    const progress = () => {
      // One update per percent: a version may have tens of thousands of
      // tiles.
      const percent = Math.floor((done / Math.max(total, 1)) * 100);
      if (percent === shownPercent) return;
      shownPercent = percent;
      setState(key, { status: 'downloading', done, total });
    };
    progress();

    const worker = async () => {
      while (next < missing.length && refused === null) {
        const url = missing[next++] as string;
        try {
          const tile = await tileFetch(url);
          if (tile.status === 200) {
            await cache.put(url, tile);
            done++;
          } else {
            await tile.body?.cancel();
            // No use asking for the rest without access.
            if (tile.status === 401 || tile.status === 403) refused = tile.status;
            failed++;
          }
        } catch {
          failed++;
        }
        progress();
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, missing.length) }, worker));

    if (refused !== null) throw new Error(`the tile server answered ${refused}`);
    setState(
      key,
      failed === 0 ? { status: 'done', total } : { status: 'partial', cached: done, total },
    );
  } catch (err) {
    setState(key, {
      status: 'error',
      message: err instanceof Error ? err.message : 'download failed',
    });
  }
  // The tiles count towards the shown storage use.
  void refreshStorage();
}

// Whether the version's download is running, so its cache is not deleted
// under it.
export const overlayDownloading = (mapId: string, version: string) =>
  states.get(overlayCacheName(mapId, version))?.status === 'downloading';

// After the version's cache was deleted elsewhere (the Storage widget).
export function forgetOverlayDownload(mapId: string, version: string) {
  setState(overlayCacheName(mapId, version), { status: 'none' });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// The download state of the overlay's version, read from its cache when
// first shown, as a sign-out or a new version may have dropped it since.
export function useOverlayDownload(o: OverlayVersion): OverlayDownloadState {
  const key = keyOf(o);
  const state = useSyncExternalStore(subscribe, () => states.get(key) ?? unknown);
  const { id, version } = o;
  useEffect(() => {
    if (states.get(key)?.status === 'downloading') return;
    let cancelled = false;
    readOverlayDownload({ id, version })
      .then((s) => {
        if (!cancelled && states.get(key)?.status !== 'downloading') setState(key, s);
      })
      .catch(() => {
        if (!cancelled) setState(key, { status: 'none' });
      });
    return () => {
      cancelled = true;
    };
  }, [key, id, version]);
  return state;
}
