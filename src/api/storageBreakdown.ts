import { useEffect, useSyncExternalStore } from 'react';
import { basemapCacheName, cacheStorageAvailable, parseOverlayCacheName } from './mapCaches';
import { clearOfflinePart, offlineUsage, type OfflineUsagePart } from './offlineStore';
import { forgetOverlayDownload, overlayDownloading } from './overlayDownload';
import { refreshStorage } from './storageEstimate';

// What takes the storage navigator.storage.estimate() reports, for the
// Storage widget: each Cache Storage cache and the offline data in
// IndexedDB. The browser tells only the total (Chromium also by kind, not
// by cache), so the app measures its own. Opaque responses count as 0,
// though Chromium charges each ~7 MB of quota; the widget shows the rest of
// the total as not itemized.

type Size = { items: number; bytes: number };

// A cache, by what it holds.
export type CacheInfo =
  | { kind: 'app' | 'config' | 'cache'; name: string }
  | { kind: 'overlay'; name: string; mapId: string; version: string }
  | { kind: 'basemap'; name: string; host: string };

export type StoragePart =
  | (CacheInfo & Size)
  | (Size & {
      kind: 'offline';
      name: OfflineUsagePart;
      // Rows are measured by their JSON length.
      approximate: boolean;
    });

const basemapPrefix = basemapCacheName('');

// Workbox names its precache workbox-precache-v2-<scope>; the config.json
// rule's cache is "config" (vite.config.ts).
export function classifyCache(name: string): CacheInfo {
  const overlay = parseOverlayCacheName(name);
  if (overlay) return { kind: 'overlay', name, ...overlay };
  if (name.startsWith(basemapPrefix))
    return { kind: 'basemap', name, host: name.slice(basemapPrefix.length) };
  if (name.startsWith('workbox-precache')) return { kind: 'app', name };
  if (name === 'config') return { kind: 'config', name };
  return { kind: 'cache', name };
}

// Content-Length where the response has it, so a tile is not read; a
// compressed or chunked response has none and is read.
async function responseSize(res: Response): Promise<number> {
  if (res.type === 'opaque') return 0;
  const length = Number(res.headers.get('Content-Length'));
  if (Number.isFinite(length) && length > 0) return length;
  return (await res.blob()).size;
}

// A few at a time: an overlay cache can hold tens of thousands of tiles.
const parallel = 8;

export async function measureCache(name: string): Promise<Size> {
  const cache = await caches.open(name);
  const requests = await cache.keys();
  let bytes = 0;
  let next = 0;
  const worker = async () => {
    while (next < requests.length) {
      const req = requests[next++];
      if (!req) break;
      const res = await cache.match(req, { ignoreVary: true });
      // Awaited first: `bytes += await …` would read bytes before the
      // other workers added theirs.
      const size = res ? await responseSize(res) : 0;
      bytes += size;
    }
  };
  await Promise.all(Array.from({ length: Math.min(parallel, requests.length) }, worker));
  return { items: requests.length, bytes };
}

export async function readStorageBreakdown(): Promise<StoragePart[]> {
  const parts: StoragePart[] = [];
  const offline = offlineUsage();
  if (cacheStorageAvailable()) {
    for (const name of await caches.keys()) {
      const measured = await measureCache(name);
      parts.push({ ...classifyCache(name), ...measured });
    }
  }
  const usage = await offline;
  if (usage) {
    for (const [name, u] of Object.entries(usage) as [OfflineUsagePart, Size][]) {
      if (u.items > 0) parts.push({ kind: 'offline', name, ...u, approximate: name !== 'files' });
    }
  }
  return parts.toSorted((a, b) => b.bytes - a.bytes);
}

export type BreakdownState = { parts: StoragePart[] | null; error: string | null };

// One measurement for every view, as each reads every cached response.
let state: BreakdownState = { parts: null, error: null };
let running: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(next: BreakdownState) {
  state = next;
  for (const l of listeners) l();
}

export function refreshBreakdown(): Promise<void> {
  running ??= (async () => {
    try {
      set({ parts: await readStorageBreakdown(), error: null });
    } catch (err) {
      set({
        parts: state.parts,
        error: err instanceof Error ? err.message : 'The storage could not be measured.',
      });
    } finally {
      running = null;
    }
  })();
  return running;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Measured again each time it is shown.
export function useStorageBreakdown(): BreakdownState {
  const current = useSyncExternalStore(subscribe, () => state);
  useEffect(() => {
    void refreshBreakdown();
  }, []);
  return current;
}

// Why a part cannot be deleted now; null when it can.
export function deleteBlocker(part: StoragePart): string | null {
  if (part.kind === 'overlay' && overlayDownloading(part.mapId, part.version))
    return 'The overlay is being downloaded.';
  return null;
}

// Deletes a cache or a part of the offline data, then measures again.
export async function deleteStoragePart(part: StoragePart): Promise<void> {
  const blocker = deleteBlocker(part);
  if (blocker) throw new Error(blocker);
  if (part.kind === 'offline') {
    await clearOfflinePart(part.name);
  } else {
    await caches.delete(part.name);
    if (part.kind === 'overlay') forgetOverlayDownload(part.mapId, part.version);
  }
  // One already running may have measured it before the delete.
  if (running) await running;
  await Promise.all([refreshBreakdown(), refreshStorage()]);
}
