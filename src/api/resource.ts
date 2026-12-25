import { createContext, use, useCallback, useState, useSyncExternalStore } from 'react';
import { ApiError, request } from './client';
import { getResource, putResource } from './offlineStore';

// A failed reload keeps the data loaded before. savedAt is when data was
// loaded; older than this page load when it came from the offline cache.
export type ResourceState<T> = { data: T | undefined; error: string | null; savedAt?: number };

// Loads the data of a path; request(path) by default. One that pages through a
// list, say. It must be stable (module level): it is a hook dependency.
export type Fetcher<T = unknown> = (path: string) => Promise<T>;

const defaultFetcher: Fetcher = (path) => request<unknown>(path);

// persist: false keeps a path out of the offline store, for data that must
// not be kept (missions closed long ago, say).
export type ResourceOptions = { persist?: boolean };

type Entry = {
  state: ResourceState<unknown>;
  listeners: Set<() => void>;
  // Fixed when the path is first used.
  persist: boolean;
  // The last one a caller passed; all callers of one path pass the same.
  fetch: Fetcher;
  // queued is the load to run after inflight, because something changed while
  // it was running.
  inflight: Promise<void> | null;
  queued: Promise<void> | null;
};

// Every component showing one path gets the same data from a single request,
// and a burst of reloads during a load is coalesced into one reload after it.
export type ResourceCache = {
  subscribe: (
    path: string,
    listener: () => void,
    fetch?: Fetcher,
    options?: ResourceOptions,
  ) => () => void;
  state: (path: string) => ResourceState<unknown>;
  // Resolves once data requested after the call has arrived (or failed).
  load: (path: string, fetch?: Fetcher, options?: ResourceOptions) => Promise<void>;
  // For data a write returned.
  put: (path: string, data: unknown) => void;
  // Reloads the shown paths match accepts. Paths nobody shows load anyway
  // when they are shown again.
  reloadShown: (match: (path: string) => boolean) => void;
};

const initial: ResourceState<never> = { data: undefined, error: null };

// persist keeps every loaded path in the offline store (api/offlineStore.ts)
// and shows the stored copy until the first load answers, or instead of it
// while the API cannot be reached.
export function createResourceCache({ persist = false } = {}): ResourceCache {
  const entries = new Map<string, Entry>();

  const restore = (path: string, e: Entry) => {
    void getResource(path).then((saved) => {
      if (saved && e.state.data === undefined) {
        set(e, { data: saved.data, error: null, savedAt: saved.savedAt });
      }
    });
  };

  const entry = (path: string, fetch?: Fetcher, options?: ResourceOptions): Entry => {
    let e = entries.get(path);
    if (!e) {
      e = {
        state: initial,
        listeners: new Set(),
        persist: persist && options?.persist !== false,
        fetch: defaultFetcher,
        inflight: null,
        queued: null,
      };
      entries.set(path, e);
      if (e.persist) restore(path, e);
    }
    if (fetch) e.fetch = fetch;
    return e;
  };

  const set = (e: Entry, state: ResourceState<unknown>) => {
    e.state = state;
    e.listeners.forEach((l) => l());
  };

  const start = (path: string, e: Entry): Promise<void> => {
    const p = e
      .fetch(path)
      .then(
        (data) => {
          set(e, { data, error: null, savedAt: Date.now() });
          if (e.persist) void putResource(path, data);
        },
        (err: Error) => {
          // Without an answer, data already shown stays shown without an
          // error: the offline banner says why it is not current.
          if (!(err instanceof ApiError) && e.state.data !== undefined) return;
          set(e, { ...e.state, error: err.message });
        },
      )
      .then(() => {
        e.inflight = null;
      });
    e.inflight = p;
    return p;
  };

  const load = (path: string, fetch?: Fetcher, options?: ResourceOptions): Promise<void> => {
    const e = entry(path, fetch, options);
    if (!e.inflight) return start(path, e);
    // The running load may have been answered before what asked for the
    // reload: load again after it, once however many requests come in.
    e.queued ??= e.inflight.then(() => {
      e.queued = null;
      return start(path, e);
    });
    return e.queued;
  };

  const subscribe = (
    path: string,
    listener: () => void,
    fetch?: Fetcher,
    options?: ResourceOptions,
  ) => {
    const e = entry(path, fetch, options);
    e.listeners.add(listener);
    // Nobody showed the path until now, so what is cached may be outdated.
    if (e.listeners.size === 1 && !e.inflight) void start(path, e);
    return () => {
      e.listeners.delete(listener);
    };
  };

  const put = (path: string, data: unknown) => {
    const e = entry(path);
    set(e, { data, error: null, savedAt: Date.now() });
    if (e.persist) void putResource(path, data);
    // A load running now may have been answered before the write.
    if (e.inflight) void load(path);
  };

  const reloadShown = (match: (path: string) => boolean) => {
    for (const [path, e] of entries) {
      if (e.listeners.size > 0 && match(path)) void load(path);
    }
  };

  // Creates no entry: it would be one that persists, before subscribe says
  // whether the path may be stored.
  const state = (path: string) => entries.get(path)?.state ?? initial;

  return { subscribe, state, load, put, reloadShown };
}

export const ResourceCacheContext = createContext<ResourceCache | null>(null);

export function useResourceCache(): ResourceCache {
  const cache = use(ResourceCacheContext);
  if (!cache) throw new Error('useResourceCache outside of ResourceProvider');
  return cache;
}

const noSubscribe = () => () => undefined;
const noState = () => initial;
const noLoad = () => Promise.resolve();

// Loads when the first component shows path, and again on reload. A null path
// loads nothing.
export function useResource<T>(
  path: string | null,
  fetch?: Fetcher<T>,
  options?: ResourceOptions,
): ResourceState<T> & { reload: () => Promise<void> } {
  const cache = useResourceCache();
  const persist = options?.persist;

  const subscribe = useCallback(
    (listener: () => void) =>
      path === null ? noSubscribe() : cache.subscribe(path, listener, fetch, { persist }),
    [cache, path, fetch, persist],
  );
  const state = useSyncExternalStore(
    subscribe,
    path === null ? noState : () => cache.state(path),
  ) as ResourceState<T>;
  const reload = useCallback(
    () => (path === null ? noLoad() : cache.load(path, fetch, { persist })),
    [cache, path, fetch, persist],
  );

  return { ...state, reload };
}

// The error a component sets itself (after a failed write, say) wins over the
// load error of its resources. Setting null dismisses the shown load error; a
// later failure after a successful load shows again.
export function useErrorState(
  loadError: string | null,
): [string | null, (error: string | null) => void] {
  const [own, setOwn] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  if (loadError === null && dismissed !== null) setDismissed(null);

  const setError = useCallback(
    (error: string | null) => {
      setOwn(error);
      if (error === null) setDismissed(loadError);
    },
    [loadError],
  );

  return [own ?? (loadError !== dismissed ? loadError : null), setError];
}
