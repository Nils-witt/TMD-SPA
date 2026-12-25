import { describe, expect, it } from 'vitest';
import {
  basemapCacheName,
  overlayCacheName,
  overlayCacheOf,
  parseOverlayCacheName,
  screenOverlayQuery,
  staleOverlayCaches,
} from './mapCaches';

const a = '0196f3a0-0000-7000-8000-00000000000a';
const b = '0196f3a0-0000-7000-8000-00000000000b';

describe('map cache names', () => {
  it('name a cache per overlay version and per basemap host', () => {
    expect(overlayCacheName(a, '3')).toBe(`tiles_${a}_3`);
    expect(basemapCacheName('tile.openstreetmap.org')).toBe('basemap_tile.openstreetmap.org');
  });

  it('read the map and version back', () => {
    expect(parseOverlayCacheName(`tiles_${a}_3`)).toEqual({ mapId: a, version: '3' });
    expect(parseOverlayCacheName(`tiles_${a}_current`)).toBeNull();
    expect(parseOverlayCacheName('basemap_tiles.example')).toBeNull();
    expect(parseOverlayCacheName('map-tiles')).toBeNull();
  });
});

describe('overlayCacheOf', () => {
  it('files of a numbered version, below a path too', () => {
    expect(overlayCacheOf(`https://tiles.example/maps/${a}/version/3/4/5/6.png`)).toBe(
      `tiles_${a}_3`,
    );
    expect(overlayCacheOf(`https://tiles.example/maps/${a}/version/3/bounds`)).toBe(`tiles_${a}_3`);
    expect(overlayCacheOf(`https://example.org/tiles/maps/${a}/version/12/index.json`)).toBe(
      `tiles_${a}_12`,
    );
  });

  it('not the moving current version, the list or a basemap', () => {
    expect(overlayCacheOf(`https://tiles.example/maps/${a}/version/current/4/5/6.png`)).toBeNull();
    expect(overlayCacheOf('https://tiles.example/maps')).toBeNull();
    expect(overlayCacheOf('https://tile.openstreetmap.org/4/5/6.png')).toBeNull();
  });
});

describe('the caches of a screen', () => {
  const url = `https://tiles.example/maps/${a}/version/3/4/5/6.png`;
  const own = `screen_tiles_${a}_3`;

  it("are apart from the user's", () => {
    expect(overlayCacheOf(`${url}?${screenOverlayQuery}`)).toBe(own);
    expect(overlayCacheOf(url)).toBe(`tiles_${a}_3`);
    expect(parseOverlayCacheName(own)).toBeNull();
    expect(parseOverlayCacheName(own, true)).toEqual({ mapId: a, version: '3' });
  });

  it('are pruned apart too', () => {
    const names = [own, `tiles_${a}_3`];
    expect(staleOverlayCaches(names, new Map())).toEqual([`tiles_${a}_3`]);
    expect(staleOverlayCaches(names, new Map(), true)).toEqual([own]);
  });
});

describe('staleOverlayCaches', () => {
  it('picks old versions, maps no longer listed and unreadable overlay caches', () => {
    const names = [
      `tiles_${a}_3`,
      `tiles_${a}_2`,
      `tiles_${b}_1`,
      'tiles_something',
      'basemap_tile.openstreetmap.org',
      'config',
      'workbox-precache-v2',
    ];
    expect(staleOverlayCaches(names, new Map([[a, '3']]))).toEqual([
      `tiles_${a}_2`,
      `tiles_${b}_1`,
      'tiles_something',
    ]);
  });
});
