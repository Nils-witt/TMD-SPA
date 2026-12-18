import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { basemapCacheName, overlayCacheName } from './mapCaches';
import { clearOffline, putContent } from './offlineStore';
import {
  classifyCache,
  deleteStoragePart,
  measureCache,
  readStorageBreakdown,
} from './storageBreakdown';

class FakeCache {
  entries = new Map<string, Response>();
  async match(req: Request) {
    return this.entries.get(req.url)?.clone();
  }
  async keys() {
    return [...this.entries.keys()].map((url) => new Request(url));
  }
}

class FakeCaches {
  stores = new Map<string, FakeCache>();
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

const mapId = '0196f3a0-0000-7000-8000-000000000001';
let store: FakeCaches;

beforeEach(() => {
  store = new FakeCaches();
  vi.stubGlobal('caches', store);
});

afterEach(async () => {
  await clearOffline();
  vi.unstubAllGlobals();
});

async function fill(name: string, bodies: Record<string, Response>) {
  const c = await store.open(name);
  for (const [url, res] of Object.entries(bodies)) c.entries.set(url, res);
}

describe('classifyCache', () => {
  it('tells overlays, basemaps, the app and config apart', () => {
    expect(classifyCache(overlayCacheName(mapId, '4'))).toEqual({
      kind: 'overlay',
      name: overlayCacheName(mapId, '4'),
      mapId,
      version: '4',
    });
    expect(classifyCache(basemapCacheName('tile.openstreetmap.org'))).toMatchObject({
      kind: 'basemap',
      host: 'tile.openstreetmap.org',
    });
    expect(classifyCache('workbox-precache-v2-https://app.example/').kind).toBe('app');
    expect(classifyCache('config').kind).toBe('config');
    expect(classifyCache('something-else').kind).toBe('cache');
  });
});

describe('measureCache', () => {
  it('takes Content-Length where given and reads the body otherwise', async () => {
    await fill('c', {
      'https://x.example/a': new Response('ignored', { headers: { 'Content-Length': '1000' } }),
      'https://x.example/b': new Response('12345'),
    });
    expect(await measureCache('c')).toEqual({ items: 2, bytes: 1005 });
  });

  it('measures an empty cache as nothing', async () => {
    await store.open('empty');
    expect(await measureCache('empty')).toEqual({ items: 0, bytes: 0 });
  });
});

describe('readStorageBreakdown', () => {
  it('lists every cache, largest first', async () => {
    await fill('config', { 'https://app.example/config.json': new Response('{}') });
    await fill(overlayCacheName(mapId, '4'), {
      'https://t.example/1.png': new Response('x'.repeat(300)),
      'https://t.example/2.png': new Response('x'.repeat(200)),
    });
    const parts = await readStorageBreakdown();
    expect(
      parts.filter((p) => p.kind !== 'offline').map((p) => [p.kind, p.items, p.bytes]),
    ).toEqual([
      ['overlay', 2, 500],
      ['config', 1, 2],
    ]);
  });

  it('adds the offline files with their sizes', async () => {
    await putContent('/api/v1/reports/1/pdf', new Blob(['x'.repeat(700)]));
    const files = (await readStorageBreakdown()).find((p) => p.kind === 'offline');
    expect(files).toEqual({
      kind: 'offline',
      name: 'files',
      items: 1,
      bytes: 700,
      approximate: false,
    });
  });
});

describe('deleteStoragePart', () => {
  it('deletes a cache and keeps the others', async () => {
    await fill('config', { 'https://app.example/config.json': new Response('{}') });
    await fill(overlayCacheName(mapId, '4'), { 'https://t.example/1.png': new Response('x') });
    const [overlay] = (await readStorageBreakdown()).filter((p) => p.kind === 'overlay');
    await deleteStoragePart(overlay!);
    expect(await store.keys()).toEqual(['config']);
  });

  it('clears one part of the offline data', async () => {
    await putContent('/api/v1/reports/1/pdf', new Blob(['x'.repeat(700)]));
    const files = (await readStorageBreakdown()).find((p) => p.kind === 'offline');
    await deleteStoragePart(files!);
    expect((await readStorageBreakdown()).some((p) => p.kind === 'offline')).toBe(false);
  });
});
