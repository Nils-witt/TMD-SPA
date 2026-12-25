import type { StyleSpecification } from 'maplibre-gl';
import { useMemo } from 'react';
import type { OverlayState } from '@/pages/dashboard/widgets/Map/overlayState';
import { useCollection } from './collection';
import { apiTarget, freshAuthHeaders, request, tilesUrl } from './client';
import type { EntityMeta } from './entity';
import { listFetcher } from './list';
import { onCache } from './connectivity';
import { pruneOverlayCaches, screenOverlayQuery } from './mapCaches';
import { overlayGrant, useOverlayGrant } from './overlayGrant';
import { useResource } from './resource';
import { onScreen } from './screenMode';
import { useServiceUrlsVersion } from './serviceUrls';

// A basemap: url is a MapLibre style JSON or the URL template of raster tiles
// (mapStyleSpec), an absolute https URL the browser loads itself, without the
// token. Names are unique; at most one style is the
// default.
export type MapStyle = EntityMeta & {
  id: string;
  name: string;
  url: string;
  is_default: boolean;
};

export const mapStylesPath = '/api/v1/map-styles';

const fetchMapStyles = listFetcher<MapStyle>('map_styles');

// Shared through the resource cache, so the admin widget's reload after a
// write updates every map.
export const useMapStyles = () => useCollection(mapStylesPath, fetchMapStyles);

// Map widgets name their style by ID; an empty or deleted ID resolves to the
// default style, else the first. undefined only without styles.
export function resolveMapStyle(styles: readonly MapStyle[], id: string): MapStyle | undefined {
  return (
    styles.find((s) => id !== '' && s.id === id) ?? styles.find((s) => s.is_default) ?? styles[0]
  );
}

// What makes a URL a template of raster tiles: XYZ tiles, Bing's quadkeys, or
// the bounding box of a WMS GetMap request. MapLibre fills them in.
const isTileTemplate = (url: string) =>
  ['{z}', '{x}', '{y}'].every((p) => url.includes(p)) ||
  url.includes('{quadkey}') ||
  url.includes('{bbox-epsg-3857}');

// Few raster maps have tiles beyond it; the map enlarges these instead of
// asking for ones that are missing.
const rasterMaxZoom = 19;

// What MapLibre's setStyle takes for a map style's url: the URL of a style
// JSON as it is, raster tiles as a style of that one layer.
export function mapStyleSpec(url: string): string | StyleSpecification {
  if (!isTileTemplate(url)) return url;
  return {
    version: 8,
    sources: {
      basemap: { type: 'raster', tiles: [url], tileSize: 256, maxzoom: rasterMaxZoom },
    },
    layers: [{ id: 'basemap', type: 'raster', source: 'basemap' }],
  };
}

export type MapStyleInput = { name: string; url: string; is_default?: boolean };

// The writes need the admin group. Making a style the default clears the
// previous one.
export const mapStylesApi = {
  create: (input: MapStyleInput) =>
    request<MapStyle>(mapStylesPath, { method: 'POST', body: JSON.stringify(input) }),
  patch: (id: string, input: Partial<MapStyleInput>) =>
    request<MapStyle>(`${mapStylesPath}/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
  remove: (id: string) =>
    request<void>(`${mapStylesPath}/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};

// A map of the tile server (tileserve-go), drawn over the basemap. The browser
// loads the list, bounds and tiles from the tile server itself (tilesBaseUrl
// and mtlsTilesBaseUrl of config.json), which decides who sees which map.
// version is the map's current one, which the tiles are loaded from: a
// numbered version never changes, so it has a cache of its own
// (mapCaches.ts).
export type Overlay = { id: string; name: string; description: string; version: string };

// enabled is false, and the list empty, without a tile server.
export type Overlays = { enabled: boolean; overlays: Overlay[] };

// In degrees.
export type GeoBounds = { west: number; south: number; east: number; north: number };

export type OverlayBounds = GeoBounds & { min_zoom: number; max_zoom: number };

// A JSON answer the tile server needs longer for is of no use to the map.
const tilesTimeout = 10_000;

export class TileServerError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'TileServerError';
    this.status = status;
  }
}

// With OIDC the tile server gets the user's token and no cookies; behind the
// mTLS proxy the client certificate, which a browser only presents
// cross-origin with credentials.
export async function tilesAuth(): Promise<Pick<RequestInit, 'credentials' | 'headers'>> {
  return apiTarget() === 'mtls'
    ? { credentials: 'include', headers: {} }
    : { credentials: 'omit', headers: await freshAuthHeaders() };
}

// A GET of the tile server. Throws TileServerError (status 0 without a tile
// server), or what fetch throws.
async function tilesFetch(path: string, signal?: AbortSignal): Promise<Response> {
  const url = tilesUrl(path);
  if (url === null) throw new TileServerError(0, 'no tile server configured');
  const timeout = AbortSignal.timeout(tilesTimeout);
  const { credentials, headers } = await tilesAuth();
  const res = await fetch(url, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    credentials,
    headers: { Accept: 'application/json', ...headers },
  });
  if (!res.ok) {
    await res.body?.cancel();
    throw new TileServerError(
      res.status,
      res.status === 404 ? 'overlay not found' : `the tile server answered ${res.status}`,
    );
  }
  return res;
}

const tilesJson = async <T>(path: string) => (await (await tilesFetch(path)).json()) as T;

// A map as the tile server lists it.
type TileMap = { uuid: string; name: string; description?: string; currentVersion?: string };

// Maps without a current version have no tiles to show and are left out; the
// rest sorted by name, ignoring case.
export function toOverlays(maps: readonly TileMap[]): Overlay[] {
  return maps
    .filter((m) => m.currentVersion)
    .map((m) => ({
      id: m.uuid,
      name: m.name,
      description: m.description ?? '',
      version: m.currentVersion ?? '',
    }))
    .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
}

// The resource cache's key, per tile server, so another URL loads anew; the
// fetcher asks the tile server. A screen lists what its operator sent, so its
// list is another one with each grant.
const overlaysKey = (grant: string | null) =>
  `${overlaysKeyPrefix}${tilesUrl('') ?? ''}/maps${grant === null ? '' : `#${grant}`}`;

const overlaysKeyPrefix = 'tiles:';
export const isOverlaysKey = (key: string) => key.startsWith(overlaysKeyPrefix);

// Each answer drops the cached versions it no longer shows: of maps gone or
// out of the user's sight, and versions replaced by another.
async function fetchOverlays(): Promise<Overlays> {
  if (tilesUrl('') === null) return { enabled: false, overlays: [] };
  const grant = overlayGrant.key();
  // The tile server refuses the list without a token.
  const listed = !onScreen() || (await overlayGrant.usable());
  const overlays = listed ? toOverlays(await tilesJson<TileMap[]>('/maps')) : [];
  // The answer is stored: not after the link's data was deleted.
  if (overlayGrant.key() !== grant) throw new Error('The overlays were sent anew.');
  // A local cache may still list an older version, which must not cost the
  // user the downloaded current one. A screen downloads none.
  if (onScreen() ? overlayGrant.key() !== null : !onCache()) {
    const current = new Map(overlays.map((o) => [o.id, o.version]));
    void pruneOverlayCaches(current, onScreen()).catch(() => {});
  }
  return { enabled: true, overlays };
}

// Read from the tile server once per page load, on a screen again with each
// new token.
export function useOverlays() {
  useServiceUrlsVersion();
  const grant = useOverlayGrant();
  const { data, error } = useResource<Overlays>(overlaysKey(grant), fetchOverlays, {
    // A screen without a link stores nothing.
    persist: !onScreen() || grant !== null,
  });
  return { overlays: data, error };
}

export type OverlayVersion = Pick<Overlay, 'id' | 'version'>;

// The query names the service worker's cache (mapCaches.ts).
const filePath = (o: OverlayVersion, file: string) =>
  `/maps/${encodeURIComponent(o.id)}/version/${encodeURIComponent(o.version)}/${file}` +
  (onScreen() ? `?${screenOverlayQuery}` : '');

// A file of the version (a tile, bounds, index.json); null without a tile
// server.
export const overlayFileUrl = (o: OverlayVersion, file: string) => tilesUrl(filePath(o, file));

// MapLibre requests the tiles itself; Map's transformRequest adds the
// credentials.
export const overlayTileUrl = (o: OverlayVersion) => overlayFileUrl(o, '{z}/{x}/{y}.png');

// Whether MapLibre's request for url goes to the tile server.
export function isTileServerUrl(url: string): boolean {
  const base = tilesUrl('/');
  return base !== null && url.startsWith(new URL(base, globalThis.location?.href).href);
}

type TileBounds = {
  west: number;
  south: number;
  east: number;
  north: number;
  minZoom: number;
  maxZoom: number;
};

export const fetchOverlayBounds = async (o: OverlayVersion): Promise<OverlayBounds> => {
  const b = await tilesJson<TileBounds>(filePath(o, 'bounds'));
  return {
    west: b.west,
    south: b.south,
    east: b.east,
    north: b.north,
    min_zoom: b.minZoom,
    max_zoom: b.maxZoom,
  };
};

// Checks the tile server's /version: null and its version if it answers,
// else a short reason.
export async function probeTileServer(
  signal?: AbortSignal,
): Promise<{ error: string | null; version: string | null }> {
  try {
    const v = (await (await tilesFetch('/version', signal)).json()) as {
      version?: string;
      commit?: string;
    };
    return { error: null, version: v.version || v.commit?.slice(0, 7) || null };
  } catch (err) {
    if (err instanceof TileServerError) {
      return { error: err.status === 0 ? err.message : `HTTP ${err.status}`, version: null };
    }
    if (err instanceof DOMException && err.name === 'TimeoutError') {
      return { error: 'no answer', version: null };
    }
    return { error: 'unreachable', version: null };
  }
}

// The defaults every map starts with, set by admins: the overlays switched on
// until a map (or /m's Settings) switches them itself, and the overlays every
// client is asked to download (proposedDownloads.ts; absent from an API older
// than the proposal). The metadata is absent before the first change. The
// default basemap is the map style marked is_default.
export type MapSettings = {
  default_overlays: string[];
  proposed_downloads?: string[];
} & Partial<EntityMeta>;

export type MapSettingsInput = { default_overlays: string[]; proposed_downloads: string[] };

export const mapSettingsPath = '/api/v1/map-settings';

export function useMapSettings() {
  const { data, error, reload } = useResource<MapSettings>(mapSettingsPath);
  return { settings: data, error, reload };
}

// Writing them needs the admin group. A patch changes only the lists it
// names.
export const mapSettingsApi = {
  patch: (input: Partial<MapSettingsInput>) =>
    request<MapSettings>(mapSettingsPath, { method: 'PATCH', body: JSON.stringify(input) }),
};

// Where a map starts.
export type MapView = { latitude: number; longitude: number; zoom: number };

// The overlays the maps of the session's scope start with: its own
// default_overlays (null while it inherits), else its nearest parent scope's,
// else the map settings' (always so in Global). The view they start at is
// inherited the same way on its own; without one up the tree
// (view_source 'none') each map starts at its own. Set and cleared with the
// functional maps.scope_overlays in a mission scope.
export type ScopeMapSettings = {
  scope_id: string | null;
  default_overlays: string[] | null;
  effective_default_overlays: string[];
  source: 'scope' | 'parent' | 'global';
  source_scope_id: string | null;
  // Absent from an API before the view.
  default_view?: MapView | null;
  effective_default_view?: MapView | null;
  view_source?: 'scope' | 'parent' | 'none';
  view_source_scope_id?: string | null;
} & Partial<EntityMeta>;

export const scopeMapSettingsPath = '/api/v1/scope-map-settings';

// An API without them answers 404: maps fall back to the map settings.
export function useScopeMapSettings() {
  const { data, error, reload } = useResource<ScopeMapSettings>(scopeMapSettingsPath);
  return { settings: data, error, reload };
}

// A patch changes only the fields it names; null lets the scope inherit one.
export type ScopeMapSettingsPatch = {
  default_overlays?: string[] | null;
  default_view?: MapView | null;
};

export const scopeMapSettingsApi = {
  patch: (input: ScopeMapSettingsPatch) =>
    request<ScopeMapSettings>(scopeMapSettingsPath, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
  clear: () => request<ScopeMapSettings>(scopeMapSettingsPath, { method: 'DELETE' }),
};

// The view the maps of the session's scope start at; null without one (or
// while loading, or from an API without it).
export function useScopeMapView(): MapView | null {
  const { settings } = useScopeMapSettings();
  return settings?.effective_default_view ?? null;
}

const noDefaults: Readonly<Record<string, OverlayState>> = {};

// The overlays a map starts with: the scope's effective defaults, else (an
// API without them) the map settings'. While the scope's load, the global
// ones would switch on overlays the scope may not want, so none are on until
// the scope's answer or fail.
export function defaultOverlayIds(
  scoped: ScopeMapSettings | undefined,
  scopedError: string | null,
  settings: MapSettings | undefined,
): readonly string[] | undefined {
  if (scoped) return scoped.effective_default_overlays;
  return scopedError ? settings?.default_overlays : undefined;
}

// The overlay states a map starts with, beneath its own.
export function useDefaultOverlayStates(): Readonly<Record<string, OverlayState>> {
  const { settings } = useMapSettings();
  const { settings: scoped, error: scopedError } = useScopeMapSettings();
  const ids = defaultOverlayIds(scoped, scopedError, settings);
  return useMemo(
    () =>
      ids && ids.length > 0
        ? Object.fromEntries(ids.map((id) => [id, { on: true, opacity: 1 }]))
        : noDefaults,
    [ids],
  );
}
