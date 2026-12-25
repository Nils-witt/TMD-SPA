// The Cache Storage caches of the map, shared by the page and the service
// worker (src/sw/custom.ts), so it imports nothing of the app.
//
// Each version of a tile server map has a cache of its own,
// tiles_<map>_<version>: a numbered version never changes, so its tiles are
// kept until the map moves to another version, disappears from the user's
// list, or the user signs out. Basemaps (styles, sprites, glyphs and tiles
// of any other host) are kept per host, basemap_<host>.

// The service key of the tile server, in the place of a server ID: one tile
// server is configured at a time, reached by its OIDC or its mTLS URL.
const tilesServer = 'tiles';

const overlayPrefix = `${tilesServer}_`;
const basemapPrefix = 'basemap_';

// A screen's overlays (/screen) are those an operator sent it, not the
// signed-in user's of the same browser: they have caches of their own, so
// neither clears the other's. The service worker knows them by this query.
const screenPrefix = `screen_${overlayPrefix}`;
const screenParam = 'screen';
export const screenOverlayQuery = `${screenParam}=1`;

// The single cache every map request went to before.
export const legacyMapTilesCache = 'map-tiles';

const prefixOf = (screen: boolean) => (screen ? screenPrefix : overlayPrefix);

export const overlayCacheName = (mapId: string, version: string, screen = false) =>
  `${prefixOf(screen)}${mapId}_${version}`;

export const basemapCacheName = (host: string) => `${basemapPrefix}${host}`;

export const isOverlayCache = (name: string, screen = false) => name.startsWith(prefixOf(screen));

const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const overlayCacheRe = new RegExp(`^(${uuid})_(\\d+)$`, 'i');

// The map and version an overlay cache holds; null for any other cache.
export function parseOverlayCacheName(
  name: string,
  screen = false,
): { mapId: string; version: string } | null {
  if (!isOverlayCache(name, screen)) return null;
  const [, mapId, version] = overlayCacheRe.exec(name.slice(prefixOf(screen).length)) ?? [];
  return mapId && version ? { mapId, version } : null;
}

// A file of a numbered version: its tiles, bounds and index.json. Unanchored
// at the start, as the tile server may be served below a path. "current" and
// aliases move, so they never match.
const overlayFileRe = new RegExp(`/maps/(${uuid})/version/(\\d+)/[^?#]+$`, 'i');

// The cache a request for url belongs to, if it is a file of a numbered
// tile server map version.
export function overlayCacheOf(url: string): string | null {
  const { pathname, searchParams } = new URL(url);
  const [, mapId, version] = overlayFileRe.exec(pathname) ?? [];
  return mapId && version ? overlayCacheName(mapId, version, searchParams.has(screenParam)) : null;
}

// The overlay caches of versions that are no longer shown: of maps missing
// from current (map ID → current version), or of another version.
export function staleOverlayCaches(
  names: readonly string[],
  current: ReadonlyMap<string, string>,
  screen = false,
): string[] {
  return names.filter((name) => {
    const parsed = parseOverlayCacheName(name, screen);
    if (parsed) return current.get(parsed.mapId) !== parsed.version;
    // An overlay cache this version cannot read is of no use either.
    return isOverlayCache(name, screen);
  });
}

// No Cache Storage on plain http other than localhost.
export const cacheStorageAvailable = () => typeof caches !== 'undefined';

async function deleteCaches(pick: (names: string[]) => string[]): Promise<void> {
  if (!cacheStorageAvailable()) return;
  const names = pick(await caches.keys());
  await Promise.all(names.map((name) => caches.delete(name)));
}

// Drops the cached versions the list of maps no longer shows.
export const pruneOverlayCaches = (current: ReadonlyMap<string, string>, screen = false) =>
  deleteCaches((names) => staleOverlayCaches(names, current, screen));

// On sign-out and a 401: the overlays are behind the user's token, the
// basemaps are not. A screen's when its link ends.
export const deleteOverlayCaches = (screen = false) =>
  deleteCaches((names) =>
    names.filter((n) => isOverlayCache(n, screen) || (!screen && n === legacyMapTilesCache)),
  );
