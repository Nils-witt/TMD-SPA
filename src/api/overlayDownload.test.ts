import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setAccessTokenSource, setTilesBaseUrls } from './client';
import { overlayCacheName } from './mapCaches';
import { downloadOverlay, readOverlayDownload } from './overlayDownload';

// Just enough Cache Storage for the download: keyed by URL.
class FakeCache {
  entries = new Map<string, Response>();
  async match(req: string) {
    return this.entries.get(req)?.clone();
  }
  async put(req: string, res: Response) {
    this.entries.set(req, res);
  }
  async keys() {
    return [...this.entries.keys()].map((url) => new Request(url));
  }
}

class FakeCaches {
  stores = new Map<string, FakeCache>();
  async has(name: string) {
    return this.stores.has(name);
  }
  async open(name: string) {
    let c = this.stores.get(name);
    if (!c) {
      c = new FakeCache();
      this.stores.set(name, c);
    }
    return c;
  }
  async keys() {
    return [...this.stores.keys()];
  }
  async delete(name: string) {
    return this.stores.delete(name);
  }
}

const id = '0196f3a0-0000-7000-8000-000000000001';
const base = `https://tiles.example/maps/${id}/version/4`;
const index = {
  tiles: [
    { z: 0, x: 0, y: 0 },
    { z: 1, x: 0, y: 0 },
    { z: 1, x: 1, y: 0 },
  ],
};

let store: FakeCaches;
let tileStatus: (url: string) => number;
let fetch: ReturnType<typeof vi.fn>;

beforeEach(() => {
  setTilesBaseUrls('https://tiles.example');
  setAccessTokenSource(() => 'tok');
  store = new FakeCaches();
  vi.stubGlobal('caches', store);
  tileStatus = () => 200;
  fetch = vi.fn(async (url: string) =>
    url.endsWith('index.json')
      ? new Response(JSON.stringify(index), { status: 200 })
      : new Response('png', { status: tileStatus(url) }),
  );
  vi.stubGlobal('fetch', fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  setTilesBaseUrls();
  setAccessTokenSource(() => null);
});

describe('downloadOverlay', () => {
  it("stores the index and every tile in the version's cache", async () => {
    // Its own version per test, as the states are kept per cache.
    const o = { id, version: '4' };
    expect(await readOverlayDownload(o)).toEqual({ status: 'none' });
    await downloadOverlay(o);
    const cache = store.stores.get(overlayCacheName(id, '4'));
    expect([...(cache?.entries.keys() ?? [])].sort()).toEqual(
      [`${base}/index.json`, `${base}/0/0/0.png`, `${base}/1/0/0.png`, `${base}/1/1/0.png`].sort(),
    );
    expect(await readOverlayDownload(o)).toEqual({ status: 'done', total: 3 });
    const [, init] = fetch.mock.calls[1] as [string, RequestInit];
    expect(init.headers).toMatchObject({ Authorization: 'Bearer tok' });
    expect(init.credentials).toBe('omit');
  });

  it('counts a failed tile as partial and fetches only the missing ones again', async () => {
    const o = { id, version: '4' };
    tileStatus = (url) => (url.endsWith('/1/1/0.png') ? 500 : 200);
    await downloadOverlay(o);
    expect(await readOverlayDownload(o)).toEqual({ status: 'partial', cached: 2, total: 3 });

    tileStatus = () => 200;
    fetch.mockClear();
    await downloadOverlay(o);
    const urls = fetch.mock.calls.map(([url]) => url as string);
    expect(urls).toEqual([`${base}/index.json`, `${base}/1/1/0.png`]);
    expect(await readOverlayDownload(o)).toEqual({ status: 'done', total: 3 });
  });

  it('stops when the tile server refuses access', async () => {
    tileStatus = () => 403;
    await downloadOverlay({ id, version: '4' });
    // Six workers each give up after their first refused tile at most.
    expect(fetch.mock.calls.length).toBeLessThanOrEqual(1 + 6);
    expect(await readOverlayDownload({ id, version: '4' })).toEqual({
      status: 'partial',
      cached: 0,
      total: 3,
    });
  });

  it('reports nothing downloaded for tiles the map cached alone', async () => {
    const cache = await store.open(overlayCacheName(id, '4'));
    await cache.put(`${base}/0/0/0.png`, new Response('png'));
    expect(await readOverlayDownload({ id, version: '4' })).toEqual({ status: 'none' });
  });
});
