import { useSyncExternalStore } from 'react';
import {
  abortInstanceRequests,
  ApiError,
  sessionEndedEvent,
  setAccessTokenSource,
  setApiTarget,
  setSessionIdSource,
  setTokenRefresh,
  unauthorizedEvent,
} from '@/api/client';
import { instanceState, onInstanceSwitch } from '@/api/instanceSwitch';
import { clearOffline } from '@/api/offlineStore';
import {
  fetchScreenSelf,
  type Registered,
  registerScreen,
  type ScreenLink,
  type ScreenSelf,
  screensUnsupported,
} from '@/api/screens';

// A screen's life without a user: it registers itself, keeps the credential
// it gets, and shows what the operator who links it sends, until the link
// ends. Everything it stored for a link is deleted with the link.
//
// The credential belongs to the browser, per instance (every instance has its
// own screens): two windows of one browser are the same screen.

export type ScreenSession = {
  // Null until registered, or known from before.
  self: ScreenSelf | null;
  // Names what the stored data belongs to: the link and what it may see.
  // Everything shown starts over when it changes. '' without a link.
  dataKey: string;
  // While the data of the link before is deleted.
  clearing: boolean;
  // Why it could not register.
  error: string | null;
};

type Stored = { credential: string; self: ScreenSelf };

const recordKey = (instance: string) => `universam.screen.session.${instance}`;
// The dataKey of what the offline store holds.
const dataKeyKey = 'universam.screen.data';
const lockName = 'universam.screen.register';

export const pollInterval = 60_000;
// setTimeout counts in 32 bits; a link can last longer.
const maxTimeout = 2 ** 31 - 1;
// An API whose clock is behind this screen's may still call a link valid.
const minExpiryRetry = 15_000;
const minRetry = 2_000;
const maxRetry = 60_000;

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const write = (key: string, value: string | null) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // storage blocked: a reload registers the screen again
  }
};

function parseStored(raw: string | null): Stored | null {
  try {
    const s = JSON.parse(raw ?? 'null') as Stored | null;
    return typeof s?.credential === 'string' && typeof s.self?.id === 'string' ? s : null;
  } catch {
    return null;
  }
}

export const linkExpired = (link: ScreenLink, now = Date.now()) =>
  Date.parse(link.expires_at) <= now;

export function dataKeyOf(instance: string, self: ScreenSelf | null): string {
  const link = self?.link;
  if (!link) return '';
  const parts = [instance, self.id, link.linked_at, link.scope.id, link.patients, link.messages];
  return JSON.stringify(parts);
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// Keeps the objects that did not change, so a poll renders nothing again.
export function mergeSelf(before: ScreenSelf | null, next: ScreenSelf): ScreenSelf {
  if (before === null) return next;
  if (same(before, next)) return before;
  if (!before.link || !next.link) return next;
  const old = before.link.state;
  const state = { ...next.link.state };
  if (same(old.layout, state.layout)) state.layout = old.layout;
  if (same(old.selection, state.selection)) state.selection = old.selection;
  if (same(old.map, state.map)) state.map = old.map;
  return { ...next, link: { ...next.link, state } };
}

const oneWindowAtATime = <T>(f: () => Promise<T>): Promise<T> =>
  typeof navigator !== 'undefined' && 'locks' in navigator
    ? (navigator.locks.request(lockName, f) as Promise<T>)
    : f();

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

export function createScreenSession() {
  let state: ScreenSession = { self: null, dataKey: '', clearing: false, error: null };
  let credential: string | null = null;
  // Counts the credentials: an answer for an earlier one is dropped.
  let generation = 0;
  let inflight: Promise<void> | null = null;
  let again = false;
  let applying: Promise<void> = Promise.resolve();
  let registering = false;
  let retryDelay = minRetry;
  // Whether the API ever took the credential.
  let accepted = false;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let expiryTimer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();

  const set = (patch: Partial<ScreenSession>) => {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  };

  const instance = () => instanceState().active.id;

  const store = (self: ScreenSelf) => {
    if (credential !== null) {
      write(recordKey(instance()), JSON.stringify({ credential, self } satisfies Stored));
    }
  };

  function armExpiry(link: ScreenLink | null) {
    clearTimeout(expiryTimer);
    if (!link) return;
    const left = Date.parse(link.expires_at) - Date.now();
    const wait = left > 0 ? Math.min(left, maxTimeout) : minExpiryRetry;
    // The API decides; without its answer the link ends by this clock.
    expiryTimer = setTimeout(() => void refresh(), wait);
  }

  // One after the other: deleting data takes a while.
  const apply = (next: ScreenSelf | null, forGeneration: number) => {
    applying = applying.then(async () => {
      if (generation !== forGeneration) return;
      const key = dataKeyOf(instance(), next);
      // After a reload, what the store holds is known from the storage only.
      const held = state.dataKey === '' ? (read(dataKeyKey) ?? '') : state.dataKey;
      if (key !== held) {
        // Nothing of the old link stays on the screen while its data goes,
        // and no late answer may be stored after it.
        set({ clearing: true, dataKey: '' });
        await tick();
        abortInstanceRequests();
        await clearOffline();
        write(dataKeyKey, key === '' ? null : key);
        if (generation !== forGeneration) {
          set({ clearing: false });
          return;
        }
      }
      const self = next && mergeSelf(state.self, next);
      if (self) store(self);
      set({ self, dataKey: key, clearing: false });
      armExpiry(self?.link ?? null);
    });
    return applying;
  };

  const withoutLink = (self: ScreenSelf): ScreenSelf => ({ ...self, link: null, permissions: [] });

  async function load(mine: number) {
    try {
      const self = await fetchScreenSelf();
      if (generation === mine) {
        accepted = true;
        retryDelay = minRetry;
      }
      if (generation === mine) await apply(self, mine);
    } catch (err) {
      if (generation !== mine) return;
      if (err instanceof ApiError && err.status === 401) {
        // The API no longer knows this screen.
        await forget();
        return;
      }
      const { self } = state;
      if (self?.link && linkExpired(self.link)) await apply(withoutLink(self), mine);
      else armExpiry(self?.link ?? null);
    }
  }

  // Asks the API for the screen's state. Asked again meanwhile, what runs may
  // have been answered before what asked, so it loads once more.
  function refresh(): Promise<void> {
    if (credential === null) return Promise.resolve();
    if (inflight) {
      again = true;
      return inflight;
    }
    const p: Promise<void> = (async () => {
      do {
        again = false;
        await load(generation);
      } while (again && credential !== null);
    })().finally(() => {
      if (inflight === p) inflight = null;
    });
    inflight = p;
    return p;
  }

  async function forget() {
    const key = recordKey(instance());
    // Another window may have registered anew already.
    if (parseStored(read(key))?.credential === credential) write(key, null);
    credential = null;
    generation++;
    await apply(null, generation);
    // An API that refuses even a new credential is not asked for one after
    // the other.
    if (accepted) void register();
    else registerLater();
  }

  function adopt(s: Stored) {
    credential = s.credential;
    accepted = false;
    generation++;
    const { self } = s;
    // Offline the link holds until it ends by this screen's clock.
    const shown = self.link && linkExpired(self.link) ? withoutLink(self) : self;
    return apply(shown, generation);
  }

  function registerLater() {
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => void register(), retryDelay);
    retryDelay = Math.min(retryDelay * 2, maxRetry);
  }

  async function register(): Promise<void> {
    if (registering || credential !== null) return;
    registering = true;
    const at = instance();
    clearTimeout(retryTimer);
    try {
      const got = await oneWindowAtATime(async (): Promise<Stored> => {
        // Another window may have been first.
        const known = parseStored(read(recordKey(at)));
        if (known) return known;
        const r: Registered = await registerScreen();
        const self: ScreenSelf = { id: r.id, name: r.name, link: null, permissions: [] };
        const s: Stored = { credential: r.credential, self };
        write(recordKey(at), JSON.stringify(s));
        return s;
      });
      if (instance() !== at) return;
      set({ error: null });
      await adopt(got);
      void refresh();
    } catch (err) {
      if (instance() !== at) return;
      set({
        error: screensUnsupported(err)
          ? 'This API has no screens yet.'
          : err instanceof Error
            ? err.message
            : String(err),
      });
      registerLater();
    } finally {
      registering = false;
      if (credential === null && instance() !== at) void register();
    }
  }

  // The instance's own screen: known from before, or registered anew.
  async function open() {
    credential = null;
    generation++;
    clearTimeout(retryTimer);
    const known = parseStored(read(recordKey(instance())));
    if (known) {
      await adopt(known);
      await refresh();
      return;
    }
    await apply(null, generation);
    await register();
  }

  function start() {
    setApiTarget('oidc');
    setAccessTokenSource(() => credential);
    // A user of this browser has a session; the screen does not work in it.
    setSessionIdSource(() => null);
    setTokenRefresh(() => Promise.resolve());

    const ask = () => void refresh();
    window.addEventListener(unauthorizedEvent, ask);
    window.addEventListener(sessionEndedEvent, ask);
    window.addEventListener('online', ask);
    // Another window of this browser registered, or lost, the same screen.
    window.addEventListener('storage', (e) => {
      if (e.key !== recordKey(instance())) return;
      const other = parseStored(e.newValue);
      if (other && other.credential !== credential) void adopt(other).then(refresh);
    });
    onInstanceSwitch(() => void open());
    // Also keeps the screen on the operators' list.
    setInterval(ask, pollInterval);
    return open();
  }

  return {
    start,
    refresh,
    state: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export const screenSession = createScreenSession();

export const useScreenSession = () =>
  useSyncExternalStore(screenSession.subscribe, screenSession.state);
