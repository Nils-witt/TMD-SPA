import { useEffect, useSyncExternalStore } from 'react';

// How much of the browser's storage the app uses (offline data, map caches,
// the app's own files), and whether the browser keeps it when space runs low.
// Downloaded overlays make this worth showing: a best-effort origin may be
// evicted whole, offline maps included.

export type StorageState = {
  // null where the browser does not tell.
  usage: number | null;
  quota: number | null;
  persisted: boolean;
  // Whether the browser can be asked to keep the data.
  canPersist: boolean;
};

const storageManager = () =>
  typeof navigator === 'undefined' ? undefined : (navigator.storage as StorageManager | undefined);

// Missing on plain http other than localhost.
export const storageSupported = () => typeof storageManager()?.estimate === 'function';

export async function readStorage(): Promise<StorageState | null> {
  const s = storageManager();
  if (!s || typeof s.estimate !== 'function') return null;
  const [estimate, persisted] = await Promise.all([
    s.estimate(),
    typeof s.persisted === 'function' ? s.persisted() : Promise.resolve(false),
  ]);
  return {
    usage: estimate.usage ?? null,
    quota: estimate.quota ?? null,
    persisted,
    canPersist: typeof s.persist === 'function',
  };
}

const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'] as const;

export function formatBytes(bytes: number, locale?: string): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: units[unit],
    unitDisplay: 'short',
    maximumFractionDigits: unit === 0 ? 0 : 1,
  }).format(value);
}

// One state for every view of it, refreshed when one asks.
let state: StorageState | null = null;
const listeners = new Set<() => void>();

function set(next: StorageState | null) {
  state = next;
  for (const l of listeners) l();
}

export async function refreshStorage(): Promise<void> {
  try {
    set(await readStorage());
  } catch {
    // Keeps the last figures.
  }
}

// Asks the browser to keep the data. Chrome and Edge decide without asking
// (an installed app or a bookmarked site is granted), Firefox asks the user,
// Safari grants it to an app on the home screen. Resolves to whether it did.
export async function requestPersistence(): Promise<boolean> {
  const s = storageManager();
  if (!s || typeof s.persist !== 'function') return false;
  const granted = await s.persist();
  await refreshStorage();
  return granted;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Read again each time it is shown, as caches change in between.
export function useStorageState(): StorageState | null {
  const current = useSyncExternalStore(subscribe, () => state);
  useEffect(() => {
    void refreshStorage();
  }, []);
  return current;
}
