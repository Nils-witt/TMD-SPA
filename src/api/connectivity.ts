import { useSyncExternalStore } from 'react';
import { onScreen } from './screenMode';

// Offline while the event stream is down or the last request failed without
// an answer. Then the app shows what it cached and refuses changes, which
// could not be sent anyway and would be lost.

let socketLive = true;
let requestFailed = false;
// While offline: since when, for the banner.
let since: number | null = null;
const listeners = new Set<() => void>();

const isOffline = () => !socketLive || requestFailed;

function update(change: () => void) {
  const before = isOffline();
  change();
  const after = isOffline();
  if (before === after) return;
  since = after ? Date.now() : null;
  listeners.forEach((l) => l());
}

export const reportNetworkError = () =>
  update(() => {
    requestFailed = true;
  });

// When the API last answered, kept across reloads: what is cached is at
// most this current.
const lastAnswerKey = onScreen() ? 'universam.screen.lastApiAnswer' : 'universam.lastApiAnswer';

function readLastAnswer(): number | null {
  try {
    const v = Number(localStorage.getItem(lastAnswerKey));
    return v > 0 ? v : null;
  } catch {
    return null;
  }
}

let lastAnswer = readLastAnswer();

export const reportRequestOk = () => {
  lastAnswer = Date.now();
  try {
    localStorage.setItem(lastAnswerKey, String(lastAnswer));
  } catch {
    // storage blocked: the banner shows no time after a reload
  }
  update(() => {
    requestFailed = false;
  });
};

export const lastApiAnswer = () => lastAnswer;

export const setSocketLive = (live: boolean) =>
  update(() => {
    socketLive = live;
  });

export const offline = isOffline;

export function onConnectivityChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// null while online.
const snapshot = () => since;

export function useOfflineSince(): number | null {
  return useSyncExternalStore(onConnectivityChange, snapshot);
}

export const useOffline = () => useOfflineSince() !== null;

// Whether the instance in use (instances.ts) is a read-only local cache: it
// answers like the API, but takes no changes and lacks some data.
let cache = false;

export function setOnCache(v: boolean) {
  if (cache === v) return;
  cache = v;
  listeners.forEach((l) => l());
}

export const onCache = () => cache;

export const useOnCache = () => useSyncExternalStore(onConnectivityChange, onCache);

export const readOnly = () => cache || isOffline() || onScreen();

// No changes can be made: offline, at a local cache, or on a screen. Controls
// that change something ask this. What only reads asks useOffline, or
// useCloudUnavailable.
export const useReadOnly = () => useSyncExternalStore(onConnectivityChange, readOnly);

const cloudUnavailable = () => cache || isOffline();

// Data neither kept in the browser nor given to the caches cannot be shown
// (patients, UHS statistics, workflows, the backup status). Unlike
// useReadOnly, a screen at the cloud shows it.
export const useCloudUnavailable = () =>
  useSyncExternalStore(onConnectivityChange, cloudUnavailable);

// A new instance starts without the failures of the one before.
export const resetConnectivity = () =>
  update(() => {
    requestFailed = false;
    socketLive = true;
  });

export const readOnlyMessage =
  'This is a read-only local cache: changes can only be made at the cloud.';

export const screenMessage = 'A screen only shows data: nothing can be changed here.';

export const offlineMessage = 'Offline: changes are disabled until the API can be reached again.';

// Why readOnly() holds.
export const noChangesMessage = () =>
  onScreen() ? screenMessage : isOffline() ? offlineMessage : readOnlyMessage;

// fetch rejects with a TypeError when no answer arrives, and with a
// TimeoutError when a request's timeout ran out (client.ts); oidc-client-ts
// turns its own timeouts into ErrorTimeout.
export const isNetworkError = (err: unknown) =>
  err instanceof TypeError ||
  (err instanceof Error && (err.name === 'ErrorTimeout' || err.name === 'TimeoutError'));
