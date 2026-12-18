import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { putContent } from '@/api/offlineStore';
import { resetApp } from './resetApp';

const endSession = vi.fn(async () => undefined);
vi.mock('@/auth/session', () => ({ endSession: () => endSession() }));

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, v),
  };
}

let unregister: ReturnType<typeof vi.fn>;
let cacheNames: Set<string>;
let replace: ReturnType<typeof vi.fn>;

beforeEach(() => {
  unregister = vi.fn(async () => true);
  cacheNames = new Set(['workbox-precache-v2-x', 'basemap_tiles.example']);
  replace = vi.fn();
  vi.stubGlobal('navigator', {
    serviceWorker: { getRegistrations: async () => [{ unregister }, { unregister }] },
  });
  vi.stubGlobal('caches', {
    keys: async () => [...cacheNames],
    delete: async (n: string) => cacheNames.delete(n),
  });
  vi.stubGlobal('localStorage', memoryStorage());
  vi.stubGlobal('sessionStorage', memoryStorage());
  vi.stubGlobal('window', { location: { replace } });
});

afterEach(() => vi.unstubAllGlobals());

describe('resetApp', () => {
  it('ends the session and deletes every kind of storage, then starts over', async () => {
    localStorage.setItem('universam.session', 'x');
    sessionStorage.setItem('oidc.user', 'y');
    await putContent('/api/v1/reports/1/pdf', new Blob(['pdf']));

    await resetApp();

    expect(endSession).toHaveBeenCalledOnce();
    expect(unregister).toHaveBeenCalledTimes(2);
    expect(cacheNames.size).toBe(0);
    expect((await indexedDB.databases()).map((d) => d.name)).not.toContain('universam-offline');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(replace).toHaveBeenCalledWith('/');
  });

  it('goes on when a step fails', async () => {
    endSession.mockRejectedValueOnce(new Error('offline'));
    vi.stubGlobal('navigator', {
      serviceWorker: {
        getRegistrations: async () => {
          throw new Error('denied');
        },
      },
    });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    localStorage.setItem('k', 'v');

    await resetApp();

    expect(cacheNames.size).toBe(0);
    expect(localStorage.length).toBe(0);
    expect(replace).toHaveBeenCalledWith('/');
  });
});
