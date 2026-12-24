import { useEffect } from 'react';
import { homeUrls, type InstanceUrls, request, serviceUrls } from './client';
import { useCollection } from './collection';
import type { EntityMeta } from './entity';
import type { Fetcher } from './resource';

// The instances of the stack: the cloud and its read-only local caches, e.g.
// in vehicles. This module holds the list; instanceSwitch.ts decides which
// instance the app uses.

export type InstanceKind = 'cloud' | 'cache';

export type InstanceInput = {
  name: string;
  kind: InstanceKind;
  // Identify the instance to the cloud when it fetches the data; set
  // together or both empty.
  server_id: string;
  public_key: string;
  api_url: string;
  mtls_api_url: string;
  address_url: string;
  mtls_address_url: string;
  tiles_url: string;
  mtls_tiles_url: string;
  // Only the other instances call it.
  units_url: string;
  enabled: boolean;
};

export type InstanceEntry = EntityMeta & InstanceInput & { id: string };

export const instancesPath = '/api/v1/instances';

// Not paged.
const fetchInstances: Fetcher<InstanceEntry[]> = (path) =>
  request<{ instances: InstanceEntry[] }>(path).then((r) => r.instances);

export const useInstanceEntries = () => useCollection(instancesPath, fetchInstances);

// The admin group's.
export const instancesApi = {
  create: (input: InstanceInput) =>
    request<InstanceEntry>(instancesPath, { method: 'POST', body: JSON.stringify(input) }),
  patch: (id: string, input: Partial<InstanceInput>) =>
    request<InstanceEntry>(`${instancesPath}/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
  remove: (id: string) =>
    request<void>(`${instancesPath}/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

// GET /api/instance, without a sign-in: what an instance is and how new its
// data is. Positions compare only within an epoch; a later epoch sorts higher.
export type InstanceStatus = {
  kind: '' | InstanceKind;
  server_id: string;
  epoch: string;
  position: number;
  synced_at: string | null;
};

export const instanceStatusPath = '/api/instance';

export function parseInstanceStatus(v: unknown): InstanceStatus | null {
  if (typeof v !== 'object' || v === null) return null;
  const s = v as Partial<InstanceStatus>;
  if (s.kind !== '' && s.kind !== 'cloud' && s.kind !== 'cache') return null;
  return {
    kind: s.kind,
    server_id: s.server_id ?? '',
    epoch: s.epoch ?? '',
    position: s.position ?? 0,
    synced_at: s.synced_at ?? null,
  };
}

// Positive when a's data is newer.
export function compareData(a: InstanceStatus, b: InstanceStatus): number {
  if (a.epoch !== b.epoch) return a.epoch > b.epoch ? 1 : -1;
  return a.position - b.position;
}

// An instance the app can use.
export type Instance = {
  // The list's ID, or homeId for config.json's.
  id: string;
  name: string;
  kind: InstanceKind;
  serverId: string;
  urls: InstanceUrls;
};

// The instance config.json names keeps this ID, also once the list has it:
// it is there before any list was loaded.
export const homeId = 'home';

const isWebUrl = (url: string) => {
  try {
    return ['https:', 'http:'].includes(new URL(url).protocol);
  } catch {
    return false;
  }
};

const urlsOf = (e: InstanceEntry, fallback?: InstanceUrls): InstanceUrls => ({
  api: serviceUrls(e.api_url, e.mtls_api_url),
  address: serviceUrls(e.address_url, e.mtls_address_url, fallback?.address),
  tiles: serviceUrls(e.tiles_url, e.mtls_tiles_url, fallback?.tiles),
});

// config.json decides where its instance's API is; the list only adds the
// mTLS URL config.json lacks.
const homeApi = (home: InstanceUrls, own: InstanceEntry | undefined) =>
  home.api.mtls === home.api.oidc ? serviceUrls(home.api.oidc, own?.mtls_api_url) : home.api;

const isHome = (e: InstanceEntry, home: InstanceUrls, status: InstanceStatus | null) =>
  (status !== null && status.server_id !== '' && status.server_id === e.server_id) ||
  // An empty URL is the page's own origin.
  serviceUrls(e.api_url).oidc === (home.api.oidc || globalThis.location?.origin);

// config.json's instance is always there.
export type InstanceList = readonly [Instance, ...Instance[]];

// What the user can choose from: config.json's instance and the enabled ones
// of the list, the cloud first. homeStatus is what config.json's instance
// last said it is; until it did, it is taken for the cloud.
export function buildInstances(
  entries: readonly InstanceEntry[],
  homeStatus: InstanceStatus | null,
  home: InstanceUrls = homeUrls(),
): InstanceList {
  const own = entries.find((e) => isHome(e, home, homeStatus));
  const listed = own && urlsOf(own, home);
  const homeKind = own?.kind ?? (homeStatus?.kind === 'cache' ? 'cache' : 'cloud');
  const instances: Instance[] = [
    {
      id: homeId,
      name: own?.name ?? (homeKind === 'cloud' ? 'Cloud' : 'Local cache'),
      kind: homeKind,
      serverId: own?.server_id || homeStatus?.server_id || '',
      urls: {
        api: homeApi(home, own),
        address: listed?.address.oidc || listed?.address.mtls ? listed.address : home.address,
        tiles: listed?.tiles.oidc || listed?.tiles.mtls ? listed.tiles : home.tiles,
      },
    },
  ];
  for (const e of entries) {
    if (e === own || !e.enabled || !isWebUrl(e.api_url)) continue;
    instances.push({
      id: e.id,
      name: e.name,
      kind: e.kind,
      serverId: e.server_id,
      urls: urlsOf(e),
    });
  }
  instances.sort((a, b) => Number(a.kind === 'cache') - Number(b.kind === 'cache'));
  return instances as [Instance, ...Instance[]];
}

// Hands every loaded list to onList, while mounted in a shell. An older API
// (404) and a failed load keep the stored one: it is needed exactly when the
// cloud does not answer.
export function useInstanceListSync(onList: (entries: readonly InstanceEntry[]) => void) {
  const { items, loading, error } = useInstanceEntries();
  useEffect(() => {
    if (!loading && error === null) onList(items);
  }, [items, loading, error, onList]);
}
