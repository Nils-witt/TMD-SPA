import { useSyncExternalStore } from 'react';
import { abortInstanceRequests, apiTarget, homeUrls, setInstanceUrls } from './client';
import { offline, onConnectivityChange, resetConnectivity, setOnCache } from './connectivity';
import {
  buildInstances,
  compareData,
  homeId,
  type Instance,
  type InstanceEntry,
  type InstanceList,
  type InstanceStatus,
  instanceStatusPath,
  parseInstanceStatus,
} from './instances';
import { openEdits } from './openEdits';
import { onScreen } from './screenMode';
import { setSessionInstance } from './sessions';

// Which instance (instances.ts) the app uses. By default the cloud, and a
// local cache while the cloud does not answer; the user can pin one instead.
// The pin holds for the browser, the automatic choice for the tab: another
// tab may still have a form open.
//
// A screen (/screen) stays where it was put: its link exists at that instance
// only. It has a pin of its own, and none means config.json's instance.

// How long the cloud must not answer before a cache takes over, and how long
// it must answer again before the app returns: a flaky link would otherwise
// switch back and forth, and every switch starts the views over.
export const failoverAfter = 10_000;
export const returnAfter = 60_000;

const checkInterval = 5_000;
const statusTimeout = 4_000;
// Checks further apart (a sleeping device, a background tab) say nothing
// about the time between them.
const maxCheckGap = 3 * checkInterval;

// status null: no answer. since: since when it has (not) answered.
export type Health = { status: InstanceStatus | null; since: number; checkedAt: number };

export function nextHealth(
  before: Health | undefined,
  status: InstanceStatus | null,
  now: number,
): Health {
  const same =
    before !== undefined &&
    (before.status === null) === (status === null) &&
    now - before.checkedAt <= maxCheckGap;
  return { status, since: same ? before.since : now, checkedAt: now };
}

// The instance to use now; the active one when nothing better is known.
export function chooseInstance(
  instances: InstanceList,
  activeId: string,
  pinned: string | null,
  health: ReadonlyMap<string, Health>,
  now: number,
): string {
  if (pinned !== null && instances.some((i) => i.id === pinned)) return pinned;
  const active = instances.find((i) => i.id === activeId);
  const cloud = instances.find((i) => i.kind === 'cloud');
  if (!active) return (cloud ?? instances[0]).id;

  const up = (i: Instance) => (health.get(i.id)?.status ?? null) !== null;
  const lasting = (i: Instance, ms: number) => {
    const h = health.get(i.id);
    return h !== undefined && now - h.since >= ms;
  };
  if (active.kind === 'cache' && cloud && up(cloud) && lasting(cloud, returnAfter)) return cloud.id;
  if (!health.has(active.id) || up(active) || !lasting(active, failoverAfter)) return active.id;

  if (cloud && cloud !== active && up(cloud)) return cloud.id;
  // A cache without data yet has never synced.
  const caches = instances.flatMap((i) => {
    const status = health.get(i.id)?.status;
    return i !== active && i.kind === 'cache' && status?.synced_at ? [{ id: i.id, status }] : [];
  });
  caches.sort((a, b) => compareData(b.status, a.status));
  return caches[0]?.id ?? active.id;
}

// edits: a form holds unsaved text. signIn: the tab has nothing to sign in
// with at the cloud, so the user would land on the login page.
export type Waiting = { id: string; reason: 'edits' | 'signIn' };

type State = {
  instances: InstanceList;
  active: Instance;
  pinned: string | null;
  health: ReadonlyMap<string, Health>;
  // A switch that is due but held back.
  waiting: Waiting | null;
};

const listKey = 'universam.instances';
const pinKey = () => (onScreen() ? 'universam.screen.instancePin' : 'universam.instancePin');
const activeKey = 'universam.instance';

type StoredList = { entries: InstanceEntry[]; home: InstanceStatus | null };

const parse = <T>(raw: string | null): T | null => {
  try {
    return raw === null ? null : (JSON.parse(raw) as T);
  } catch {
    return null;
  }
};

const readItem = (storage: () => Storage, key: string) => {
  try {
    return storage().getItem(key);
  } catch {
    return null;
  }
};

const writeItem = (storage: () => Storage, key: string, value: string | null) => {
  try {
    if (value === null) storage().removeItem(key);
    else storage().setItem(key, value);
  } catch {
    // storage blocked: holds until the reload
  }
};

const local = () => localStorage;
const perTab = () => sessionStorage;

let stored: StoredList = { entries: [], home: null };
let state: State = initialState();

function initialState(): State {
  const instances = buildInstances([], null);
  return { instances, active: instances[0], pinned: null, health: new Map(), waiting: null };
}

const stateListeners = new Set<() => void>();
const switchListeners = new Set<() => void>();

function setState(patch: Partial<State>) {
  state = { ...state, ...patch };
  stateListeners.forEach((l) => l());
}

export function subscribeInstances(listener: () => void): () => void {
  stateListeners.add(listener);
  return () => stateListeners.delete(listener);
}

export const instanceState = () => state;
export const useInstanceState = () => useSyncExternalStore(subscribeInstances, instanceState);

export const cloudInstance = () => state.instances.find((i) => i.kind === 'cloud');

// Called after every switch: the session starts over at the new instance.
export function onInstanceSwitch(listener: () => void): () => void {
  switchListeners.add(listener);
  return () => switchListeners.delete(listener);
}

function apply(active: Instance) {
  const cache = active.kind === 'cache';
  // config.json's cloud keeps its fallbacks (client.ts) for the other services.
  const urls =
    active.id === homeId && !cache ? { ...homeUrls(), api: active.urls.api } : active.urls;
  setInstanceUrls({ urls, cache });
  setOnCache(cache);
  setSessionInstance(active.id === homeId ? null : active.id);
}

function switchTo(id: string) {
  const next = state.instances.find((i) => i.id === id);
  if (!next || next.id === state.active.id) return;
  if (!onScreen()) writeItem(perTab, activeKey, next.id);
  apply(next);
  abortInstanceRequests();
  resetConnectivity();
  // Its own answer stays, for the age of its data; the times of the others
  // start over.
  const known = state.health.get(next.id);
  setState({ active: next, health: new Map(known && [[next.id, known]]), waiting: null });
  switchListeners.forEach((l) => l());
}

// Takes over a new list or what config.json's instance said it is.
function rebuild() {
  const instances = buildInstances(stored.entries, stored.home);
  const before = state.active;
  const active = instances.find((i) => i.id === before.id);
  if (!active) {
    // Removed or disabled by an admin.
    setState({ instances });
    switchTo(chooseInstance(instances, before.id, state.pinned, state.health, Date.now()));
    return;
  }
  const moved =
    active.id !== homeId &&
    (active.urls.api.oidc !== before.urls.api.oidc ||
      active.urls.api.mtls !== before.urls.api.mtls);
  apply(active);
  setState({ instances, active });
  if (moved) {
    abortInstanceRequests();
    switchListeners.forEach((l) => l());
  }
}

function store(next: StoredList) {
  const value = JSON.stringify(next);
  if (value === JSON.stringify(stored)) return;
  stored = next;
  writeItem(local, listKey, value);
  rebuild();
}

// The list the API answered.
export const updateInstances = (entries: readonly InstanceEntry[]) =>
  // The browser has no use for the keys.
  store({ ...stored, entries: entries.map((e) => ({ ...e, public_key: '' })) });

// Before the first request, once config.json is loaded.
export function initInstances() {
  stored = parse<StoredList>(readItem(local, listKey)) ?? stored;
  const pinned = readItem(local, pinKey());
  const instances = buildInstances(stored.entries, stored.home);
  const pick = (id: string | null) => instances.find((i) => i.id === id);
  const last = onScreen() ? homeId : readItem(perTab, activeKey);
  const active = pick(pinned) ?? pick(last) ?? instances[0];
  apply(active);
  setState({ instances, active, pinned });
  if (active.id === homeId) void checkInstances([active]);

  window.addEventListener('storage', (e) => {
    if (e.key === pinKey()) {
      setState({ pinned: e.newValue });
      if (onScreen()) switchTo(e.newValue ?? homeId);
      void check();
    } else if (e.key === listKey) {
      stored = parse<StoredList>(e.newValue) ?? { entries: [], home: null };
      rebuild();
    }
  });
  // The time without an answer counts from the first check.
  onConnectivityChange(() => void check());
  setInterval(() => void check(), checkInterval);
  void check();
}

async function fetchStatus(i: Instance): Promise<InstanceStatus | null> {
  const target = apiTarget();
  try {
    const res = await fetch(`${i.urls.api[target]}${instanceStatusPath}`, {
      cache: 'no-store',
      credentials: target === 'mtls' ? 'include' : 'omit',
      signal: AbortSignal.timeout(statusTimeout),
    });
    if (!res.ok) return null;
    const status = parseInstanceStatus(await res.json());
    // Another server at its address, e.g. the same local name in another
    // vehicle's network.
    if (status && i.id !== homeId && i.serverId !== '' && status.server_id !== i.serverId) {
      return null;
    }
    return status;
  } catch {
    // No answer, or a captive portal's.
    return null;
  }
}

// Asks the given instances (all by default) what they are and how new their
// data is.
export async function checkInstances(
  instances: readonly Instance[] = state.instances,
): Promise<void> {
  const answers = await Promise.all(instances.map(fetchStatus));
  const now = Date.now();
  const health = new Map(state.health);
  instances.forEach((i, n) =>
    health.set(i.id, nextHealth(health.get(i.id), answers[n] ?? null, now)),
  );
  setState({ health });
  const home = answers[instances.findIndex((i) => i.id === homeId)];
  // Only what tells instances apart: the rest changes all the time.
  if (home && (home.kind !== stored.home?.kind || home.server_id !== stored.home.server_id)) {
    store({ ...stored, home });
  }
}

let signedIn = false;
let cloudSignIn: () => boolean = () => true;

// Whether a session runs. Without one, nothing else notices that the cloud
// does not answer.
export function setInstanceSession(running: boolean) {
  signedIn = running;
}

// Set by the session: whether the tab can sign in at the cloud by itself.
export function setCloudSignInCheck(f: () => boolean) {
  cloudSignIn = f;
}

let checking = false;

async function check() {
  if (checking || state.instances.length < 2) return;
  checking = true;
  try {
    const { active } = state;
    if (onScreen()) {
      // Only for the age of a cache's data.
      if (active.kind === 'cache') await checkInstances([active]);
      return;
    }
    // The requests and the event stream already tell that the cloud answers.
    const fine = active.kind === 'cloud' && signedIn && !offline();
    if (!fine) await checkInstances();
    // The user chose another one meanwhile.
    if (state.active.id !== active.id) return;
    const { instances, pinned } = state;
    // What a picker or an earlier outage left there is out of date.
    const health = fine ? new Map<string, Health>() : state.health;
    const id = chooseInstance(instances, active.id, pinned, health, Date.now());
    const reason = id === active.id ? null : holdBack(id, pinned);
    if (reason) {
      if (state.waiting?.id !== id || state.waiting.reason !== reason) {
        setState({ waiting: { id, reason } });
      }
      return;
    }
    if (state.waiting) setState({ waiting: null });
    switchTo(id);
  } finally {
    checking = false;
  }
}

function holdBack(id: string, pinned: string | null): Waiting['reason'] | null {
  if (openEdits.open()) return 'edits';
  const cloud = state.instances.find((i) => i.id === id)?.kind === 'cloud';
  return cloud && pinned === null && signedIn && !cloudSignIn() ? 'signIn' : null;
}

// The user's choice: an instance to stay at, or null for the automatic one,
// which goes back to the cloud at once if it answers.
export async function pinInstance(id: string | null): Promise<void> {
  writeItem(local, pinKey(), id);
  setState({ pinned: id, waiting: null });
  if (id !== null) {
    switchTo(id);
    return;
  }
  const cloud = cloudInstance();
  if (!cloud || cloud.id === state.active.id) return;
  await checkInstances([cloud]);
  if (state.pinned === null && state.health.get(cloud.id)?.status) switchTo(cloud.id);
}

// Makes the switch that was held back.
export function switchNow() {
  if (state.waiting) switchTo(state.waiting.id);
}
