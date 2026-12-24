import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addressUrl, apiUrl, applyServiceUrls, request, setAddressBaseUrls } from './client';
import { onCache, reportNetworkError, reportRequestOk } from './connectivity';
import type { Instance, InstanceEntry, InstanceList, InstanceStatus } from './instances';
import { homeId } from './instances';
import {
  chooseInstance,
  failoverAfter,
  type Health,
  initInstances,
  instanceState,
  nextHealth,
  onInstanceSwitch,
  pinInstance,
  returnAfter,
  setCloudSignInCheck,
  setInstanceSession,
  switchNow,
  updateInstances,
} from './instanceSwitch';
import { type EditField, openEdits } from './openEdits';
import { sessionStorageKey } from './sessions';

const same = { oidc: '', mtls: '' };
const instance = (id: string, kind: Instance['kind']): Instance => ({
  id,
  kind,
  name: id,
  serverId: '',
  urls: { api: same, address: same, tiles: same },
});
const all: InstanceList = [
  instance('cloud', 'cloud'),
  instance('a', 'cache'),
  instance('b', 'cache'),
];

const status = (position = 1, epoch = '1', synced: string | null = 'now'): InstanceStatus => ({
  kind: 'cache',
  server_id: '',
  epoch,
  position,
  synced_at: synced,
});

const now = 1_000_000;
const health = (states: Record<string, [InstanceStatus | null, number]>) =>
  new Map<string, Health>(
    Object.entries(states).map(([id, [s, forMs]]) => [
      id,
      { status: s, since: now - forMs, checkedAt: now },
    ]),
  );

describe('chooseInstance', () => {
  it('leaves the cloud only once it did not answer for a while', () => {
    const states = (ms: number) => health({ cloud: [null, ms], a: [status(), 0] });
    expect(chooseInstance(all, 'cloud', null, states(failoverAfter - 1), now)).toBe('cloud');
    expect(chooseInstance(all, 'cloud', null, states(failoverAfter), now)).toBe('a');
  });

  it('takes the cache with the newest data', () => {
    const down: [null, number] = [null, failoverAfter];
    expect(
      chooseInstance(
        all,
        'cloud',
        null,
        health({ cloud: down, a: [status(4), 0], b: [status(7), 0] }),
        now,
      ),
    ).toBe('b');
    expect(
      chooseInstance(
        all,
        'cloud',
        null,
        health({ cloud: down, a: [status(1, '2'), 0], b: [status(7, '1'), 0] }),
        now,
      ),
    ).toBe('a');
  });

  it('stays when no cache answers or has data', () => {
    const states = health({
      cloud: [null, failoverAfter],
      a: [null, 0],
      b: [status(0, '', null), 0],
    });
    expect(chooseInstance(all, 'cloud', null, states, now)).toBe('cloud');
  });

  it('returns once the cloud answered for a while', () => {
    const states = (ms: number) => health({ cloud: [status(), ms], a: [status(), 0] });
    expect(chooseInstance(all, 'a', null, states(returnAfter - 1), now)).toBe('a');
    expect(chooseInstance(all, 'a', null, states(returnAfter), now)).toBe('cloud');
  });

  it('leaves a cache that is gone for the cloud at once, else for another', () => {
    const gone: [null, number] = [null, failoverAfter];
    expect(
      chooseInstance(
        all,
        'a',
        null,
        health({ cloud: [status(), 0], a: gone, b: [status(), 0] }),
        now,
      ),
    ).toBe('cloud');
    expect(
      chooseInstance(all, 'a', null, health({ cloud: gone, a: gone, b: [status(), 0] }), now),
    ).toBe('b');
  });

  it('follows the pin, unless it is no longer listed', () => {
    const states = health({ cloud: [status(), returnAfter] });
    expect(chooseInstance(all, 'a', 'a', states, now)).toBe('a');
    expect(chooseInstance(all, 'cloud', 'b', new Map(), now)).toBe('b');
    expect(chooseInstance(all, 'gone', 'gone', new Map(), now)).toBe('cloud');
  });
});

describe('nextHealth', () => {
  it('starts over on a change and after a pause between the checks', () => {
    const first = nextHealth(undefined, null, 0);
    expect(nextHealth(first, null, 5_000).since).toBe(0);
    expect(nextHealth(first, status(), 5_000).since).toBe(5_000);
    expect(nextHealth(first, null, 3_600_000).since).toBe(3_600_000);
  });
});

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  } as Storage;
}

const entry = (over: Partial<InstanceEntry>) =>
  ({
    name: 'ELW 1',
    kind: 'cache',
    server_id: 'srv-elw',
    public_key: 'KEY',
    mtls_api_url: '',
    address_url: '',
    mtls_address_url: '',
    tiles_url: '',
    mtls_tiles_url: '',
    units_url: '',
    enabled: true,
    ...over,
  }) as InstanceEntry;

describe('switching', () => {
  // Which hosts answer, and as which server.
  let up: Record<string, string>;
  let switched: () => void;
  let stop: () => void;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('localStorage', memoryStorage());
    vi.stubGlobal('sessionStorage', memoryStorage());
    vi.stubGlobal('window', { addEventListener: () => undefined, dispatchEvent: () => true });
    up = { '': 'srv-cloud', 'https://api.elw1': 'srv-elw' };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const host = url.replace(/\/api\/.*/, '');
        const id = up[host];
        if (id === undefined) throw new TypeError('Failed to fetch');
        return Response.json({ ...status(), kind: host ? 'cache' : 'cloud', server_id: id });
      }),
    );
    switched = vi.fn();
    stop = onInstanceSwitch(switched);
    initInstances();
    updateInstances([entry({ id: 'elw', api_url: 'https://api.elw1' })]);
    setInstanceSession(true);
    setCloudSignInCheck(() => true);
    reportRequestOk();
  });

  afterEach(async () => {
    await pinInstance(homeId);
    await pinInstance(null);
    updateInstances([]);
    stop();
    reportRequestOk();
    setInstanceSession(false);
    setAddressBaseUrls();
    applyServiceUrls(undefined);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const cloudDown = () => {
    delete up[''];
    reportNetworkError();
  };

  it("signs in with a certificate at the listed mTLS URL of config.json's cloud", async () => {
    setAddressBaseUrls('https://address.cloud');
    updateInstances([
      entry({
        id: 'c',
        kind: 'cloud',
        server_id: 'srv-cloud',
        api_url: 'https://api.cloud',
        mtls_api_url: 'https://mtls.api.cloud',
      }),
    ]);
    // Until config.json's instance said which entry it is.
    await vi.advanceTimersByTimeAsync(0);
    expect(apiUrl('/x', 'mtls')).toBe('https://mtls.api.cloud/x');
    expect(apiUrl('/x', 'oidc')).toBe('/x');
    expect(addressUrl('/y')).toBe('https://address.cloud/y');
  });

  it('goes to the cache and back, with all three services', async () => {
    setAddressBaseUrls('https://address.cloud');
    const keyAtCloud = sessionStorageKey();
    cloudDown();
    await vi.advanceTimersByTimeAsync(failoverAfter + 10_000);

    expect(instanceState().active.id).toBe('elw');
    expect(switched).toHaveBeenCalledTimes(1);
    expect(onCache()).toBe(true);
    expect(apiUrl('/x')).toBe('https://api.elw1/x');
    // It has no address directory; the cloud's is not asked instead, nor the
    // one in the service URLs, which are the cloud's too.
    applyServiceUrls({
      address_url: 'https://address.api',
      mtls_address_url: '',
      tiles_url: '',
      mtls_tiles_url: '',
    });
    expect(addressUrl('/y')).toBeNull();
    expect(sessionStorageKey()).not.toBe(keyAtCloud);

    up[''] = 'srv-cloud';
    await vi.advanceTimersByTimeAsync(returnAfter - 5_000);
    expect(instanceState().active.id).toBe('elw');
    await vi.advanceTimersByTimeAsync(15_000);
    expect(instanceState().active.id).toBe(homeId);
    expect(onCache()).toBe(false);
    expect(addressUrl('/y')).toBe('https://address.api/y');
    expect(sessionStorageKey()).toBe(keyAtCloud);
  });

  it('refuses another server at the address of a cache', async () => {
    up['https://api.elw1'] = 'someone-else';
    cloudDown();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(instanceState().active.id).toBe(homeId);
  });

  it('waits for unsaved input, until told otherwise', async () => {
    const form = {};
    const field: EditField & { value: string } = {
      isConnected: true,
      value: '',
      closest: (s) => (s === 'form' ? form : null),
    };
    openEdits.focused(field);
    field.value = 'Patient walks';
    openEdits.changed(field);
    cloudDown();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(instanceState().active.id).toBe(homeId);
    expect(instanceState().waiting).toEqual({ id: 'elw', reason: 'edits' });
    switchNow();
    expect(instanceState().active.id).toBe('elw');
    field.value = '';
  });

  it('does not return to a login page by itself', async () => {
    cloudDown();
    await vi.advanceTimersByTimeAsync(20_000);
    setCloudSignInCheck(() => false);
    up[''] = 'srv-cloud';
    await vi.advanceTimersByTimeAsync(returnAfter + 20_000);
    expect(instanceState().active.id).toBe('elw');
    expect(instanceState().waiting?.reason).toBe('signIn');
  });

  it('stays at a pinned instance', async () => {
    await pinInstance('elw');
    await vi.advanceTimersByTimeAsync(returnAfter * 2);
    expect(instanceState().active.id).toBe('elw');
    // Automatic goes back at once.
    await pinInstance(null);
    expect(instanceState().active.id).toBe(homeId);
  });

  it('leaves a cache an admin removed, and stores no keys', async () => {
    expect(localStorage.getItem('universam.instances')).not.toContain('KEY');
    await pinInstance('elw');
    updateInstances([]);
    expect(instanceState().active.id).toBe(homeId);
  });

  it('sends a cache no changes but sessions', async () => {
    await pinInstance('elw');
    const post = (path: string) => request(path, { method: 'POST' }, { anonymous: true });
    await expect(post('/api/v1/missions')).rejects.toThrow(/read-only local cache/);
    await expect(post('/api/v1/sessions-other')).rejects.toThrow(/read-only local cache/);
    await expect(post('/api/v1/sessions')).resolves.toBeDefined();
  });

  it('ends the requests to the instance it leaves', async () => {
    vi.stubGlobal(
      'fetch',
      (_: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        }),
    );
    const pending = request('/api/v1/missions', undefined, { anonymous: true });
    const refused = expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    await pinInstance('elw');
    await refused;
  });
});
