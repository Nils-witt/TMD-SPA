import type { GeoBounds } from './maps';

// Reads the capabilities of a WMTS 1.0.0 server and turns its layers into
// raster tiles MapLibre can show: a URL template with {z} (or {zz}, see
// mapLibreTiles), {x} and {y} in Web Mercator.

export type WmtsSource = {
  tile_url: string;
  // In pixels.
  tile_size: 256 | 512;
  min_zoom: number;
  max_zoom: number;
  bounds: GeoBounds;
};

export type WmtsOffer = {
  identifier: string;
  title: string;
  description: string;
} & ({ source: WmtsSource; problem: null } | { source: null; problem: string });

export type WmtsCapabilities = { provider: string; layers: WmtsOffer[] };

const loadTimeout = 20_000;

// The capabilities document a server's address stands for: the address itself
// if it names one, else its GetCapabilities request. Throws on an address the
// browser may not load.
export function capabilitiesUrl(input: string): string {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new Error('Enter the full URL, starting with https://');
  }
  if (url.protocol !== 'https:') throw new Error('The URL must start with https://');
  if (url.username || url.password) throw new Error('The URL must not contain a user or password');
  url.hash = '';
  if (/\.xml$/i.test(url.pathname) || /WMTSCapabilities/i.test(url.pathname)) return url.href;
  const isCapabilities = [...url.searchParams].some(
    ([k, v]) => k.toLowerCase() === 'request' && v.toLowerCase() === 'getcapabilities',
  );
  if (isCapabilities) return url.href;
  for (const key of [...url.searchParams.keys()]) {
    if (tileParams.has(key.toLowerCase())) url.searchParams.delete(key);
  }
  url.searchParams.set('SERVICE', 'WMTS');
  url.searchParams.set('REQUEST', 'GetCapabilities');
  url.searchParams.set('VERSION', '1.0.0');
  return url.href;
}

// Loads and reads the document at url (see capabilitiesUrl), without cookies
// or the token.
export async function loadCapabilities(url: string): Promise<WmtsCapabilities> {
  let res: Response;
  try {
    // no-store also keeps the service worker from answering with an old copy.
    res = await fetch(url, {
      credentials: 'omit',
      cache: 'no-store',
      signal: AbortSignal.timeout(loadTimeout),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'TimeoutError') {
      throw new Error('The WMTS server did not answer in time', { cause: err });
    }
    throw new Error(
      'The WMTS server cannot be reached, or does not allow this app to read it (CORS)',
      { cause: err },
    );
  }
  if (!res.ok) throw new Error(`The WMTS server answered ${res.status}`);
  return parseCapabilities(await res.text(), url);
}

// --- XML ---

// By local name: the prefixes of the OWS namespace differ between servers.
const children = (el: Element | undefined, name: string) =>
  [...(el?.children ?? [])].filter((c) => c.localName === name);
const child = (el: Element | undefined, ...path: string[]) =>
  path.reduce<Element | undefined>((e, name) => children(e, name)[0], el);
const text = (el: Element | undefined, ...path: string[]) =>
  child(el, ...path)?.textContent?.trim() ?? '';
const numbers = (s: string) => s.split(/\s+/).map(Number);

// --- Tile grids ---

// Web Mercator under its official and its older codes.
const webMercator = /(?:^|[:/])(?:3857|900913|3785|102100|102113)$/;
const worldSize = 2 * Math.PI * 6378137;
// The standard's size of a pixel, in metres, which scale denominators assume.
const pixelSize = 0.00028;
const maxTileZoom = 24;

type Level = { id: string; zoom: number; size: 256 | 512 };
type Grid = { identifier: string; levels: readonly Level[] } | { problem: string };

const unusualGrid = { problem: 'Its tile grid is not the usual one of web maps' };

// The matrices that are levels of the grid MapLibre uses: the world in one
// tile at zoom 0, in 2^z by 2^z tiles at z, counted from the upper left.
function readGrid(set: Element): Grid {
  if (!webMercator.test(text(set, 'SupportedCRS'))) {
    return { problem: 'It is not offered in Web Mercator (EPSG:3857)' };
  }
  const levels = children(set, 'TileMatrix').flatMap((m): Level[] => {
    const size = Number(text(m, 'TileWidth'));
    if ((size !== 256 && size !== 512) || Number(text(m, 'TileHeight')) !== size) return [];
    const [left = NaN, top = NaN] = numbers(text(m, 'TopLeftCorner'));
    // Servers round the corner differently.
    if (!(Math.abs(left + worldSize / 2) < 1 && Math.abs(top - worldSize / 2) < 1)) return [];
    const span = Number(text(m, 'ScaleDenominator')) * pixelSize * size;
    const exact = Math.log2(worldSize / span);
    const zoom = Math.round(exact);
    if (!(Math.abs(exact - zoom) < 0.001) || zoom < 0 || zoom > maxTileZoom) return [];
    return [{ id: text(m, 'Identifier'), zoom, size }];
  });
  return levels.length === 0 ? unusualGrid : { identifier: text(set, 'Identifier'), levels };
}

// The names of the levels as one template: their number, plain or in two
// digits (00, 01, ...), after a common prefix. null if they are named
// otherwise.
function levelTemplate(levels: readonly Level[]): string | null {
  for (const [placeholder, digits] of [
    ['{z}', 1],
    [paddedZoom, 2],
  ] as const) {
    const prefixes = new Set(
      levels.map(({ id, zoom }) => {
        const n = String(zoom).padStart(digits, '0');
        return id.endsWith(n) ? id.slice(0, -n.length) : null;
      }),
    );
    const [prefix] = prefixes;
    if (prefixes.size === 1 && typeof prefix === 'string') return encode(prefix) + placeholder;
  }
  return null;
}

type LayerLevels = { min: number; max: number; size: 256 | 512; template: string };

// The levels a layer has in a grid, if one template can address them all.
function layerLevels(
  grid: Exclude<Grid, { problem: string }>,
  link: Element,
): LayerLevels | { problem: string } {
  const limits = children(child(link, 'TileMatrixSetLimits'), 'TileMatrixLimits').map((l) =>
    text(l, 'TileMatrix'),
  );
  const levels = grid.levels
    .filter(({ id }) => limits.length === 0 || limits.includes(id))
    .sort((a, b) => a.zoom - b.zoom);
  const first = levels[0];
  if (!first) return unusualGrid;
  if (levels.some((l) => l.size !== first.size)) return { problem: 'Its tiles differ in size' };
  if (levels.some((l, i) => l.zoom !== first.zoom + i)) {
    return { problem: 'Zoom levels are missing in between' };
  }
  const template = levelTemplate(levels);
  if (template === null) {
    return { problem: 'Its zoom levels are not named by their number' };
  }
  return { min: first.zoom, max: first.zoom + levels.length - 1, size: first.size, template };
}

// --- The zoom level in two digits ---

// MapLibre knows no such placeholder, so its requests carry a mark that
// padZoom replaces.
const paddedZoom = '{zz}';
const zoomMark = /wmts-zoom-(\d+)-/g;

export const mapLibreTiles = (tileUrl: string) => tileUrl.replaceAll(paddedZoom, 'wmts-zoom-{z}-');
export const padZoom = (url: string) =>
  url.replace(zoomMark, (_, zoom: string) => zoom.padStart(2, '0'));

// --- Layers ---

const world: GeoBounds = { west: -180, south: -85.051129, east: 180, north: 85.051129 };

function readBounds(layer: Element): GeoBounds {
  const box = child(layer, 'WGS84BoundingBox');
  const [west = NaN, south = NaN] = numbers(text(box, 'LowerCorner') || 'x');
  const [east = NaN, north = NaN] = numbers(text(box, 'UpperCorner') || 'x');
  const b = {
    west: Math.max(west, world.west),
    south: Math.max(south, world.south),
    east: Math.min(east, world.east),
    north: Math.min(north, world.north),
  };
  // A missing or odd area, or one across the antimeridian, limits nothing.
  return b.west < b.east && b.south < b.north ? b : world;
}

// Best first: PNG has transparency, which an overlay needs.
const formatRank = (format: string) => {
  const f = format.toLowerCase();
  if (f === 'image/png') return 0;
  if (f.startsWith('image/png')) return 1;
  if (f === 'image/webp') return 2;
  if (f === 'image/jpeg' || f === 'image/jpg') return 3;
  return Infinity;
};
const isImage = (format: string) => formatRank(format) !== Infinity;
const byRank = (a: string, b: string) => formatRank(a) - formatRank(b);

// Colons are common in identifiers, and legal in paths and queries.
const encode = (s: string) => encodeURIComponent(s).replaceAll('%3A', ':');

// Servers behind a proxy often name their own addresses with http, which an
// https page may not load. The capabilities came over https from that host.
function secured(url: string, base: string): string {
  const host = /^http:\/\/([^/?#]+)/i.exec(url)?.[1];
  const { hostname, origin } = new URL(base);
  return host && host.replace(/:80$/, '').toLowerCase() === hostname
    ? origin + url.slice('http://'.length + host.length)
    : url;
}

type Values = {
  layer: string;
  style: string;
  matrixSet: string;
  // The template of the zoom level.
  matrix: string;
  dimensions: readonly (readonly [string, string])[];
};

// {name} of a REST template, ignoring case. null if one stays unknown.
function fillTemplate(template: string, v: Values): string | null {
  const values = new Map<string, string>([
    ...v.dimensions.map(([k, value]) => [k.toLowerCase(), encode(value)] as const),
    ['layer', encode(v.layer)],
    ['style', encode(v.style)],
    ['tilematrixset', encode(v.matrixSet)],
    ['tilematrix', v.matrix],
    ['tilerow', '{y}'],
    ['tilecol', '{x}'],
  ]);
  let unknown = false;
  const url = template.replace(/\{([^{}]+)\}/g, (_, name: string) => {
    const value = values.get(name.toLowerCase());
    if (value === undefined) unknown = true;
    return value ?? '';
  });
  return unknown ? null : url;
}

// The parameters of a WMTS request, which others in a URL (a key, say) are
// kept beside.
const tileParams = new Set([
  'service',
  'request',
  'version',
  'layer',
  'style',
  'format',
  'tilematrixset',
  'tilematrix',
  'tilerow',
  'tilecol',
]);

function kvpUrl(endpoint: string, format: string, v: Values): string {
  const [path = '', query = ''] = endpoint.split('#', 1)[0]!.split('?', 2);
  const kept = query
    .split('&')
    .filter((p) => p !== '' && !tileParams.has(p.split('=', 1)[0]!.toLowerCase()));
  const params = [
    ['SERVICE', 'WMTS'],
    ['REQUEST', 'GetTile'],
    ['VERSION', '1.0.0'],
    ['LAYER', encode(v.layer)],
    ['STYLE', encode(v.style)],
    ['FORMAT', encode(format)],
    ['TILEMATRIXSET', encode(v.matrixSet)],
    ['TILEMATRIX', v.matrix],
    ['TILEROW', '{y}'],
    ['TILECOL', '{x}'],
    ...v.dimensions.map(([k, value]) => [encode(k), encode(value)]),
  ].map(([k, value]) => `${k}=${value}`);
  return `${path}?${[...kept, ...params].join('&')}`;
}

// Where GetTile takes its parameters in the query; undefined if nowhere.
function kvpEndpoint(root: Element): string | undefined {
  const operation = children(child(root, 'OperationsMetadata'), 'Operation').find(
    (o) => o.getAttribute('name') === 'GetTile',
  );
  const get = children(child(operation, 'DCP', 'HTTP'), 'Get').find((g) => {
    const encodings = children(g, 'Constraint')
      .filter((c) => c.getAttribute('name') === 'GetEncoding')
      .flatMap((c) => children(child(c, 'AllowedValues'), 'Value').map((x) => text(x)));
    return encodings.length === 0 || encodings.includes('KVP');
  });
  return get && [...get.attributes].find((a) => a.localName === 'href')?.value.trim();
}

function readSource(
  layer: Element,
  grids: ReadonlyMap<string, Grid>,
  endpoint: string | undefined,
  base: string,
): { source: WmtsSource; problem: null } | { source: null; problem: string } {
  const no = (problem: string) => ({ source: null, problem });

  const styles = children(layer, 'Style');
  const style = styles.find((s) => s.getAttribute('isDefault') === 'true') ?? styles[0];
  const dimensions = children(layer, 'Dimension').map(
    (d) => [text(d, 'Identifier'), text(d, 'Default') || text(d, 'Value')] as const,
  );
  const templates = children(layer, 'ResourceURL')
    .filter((r) => r.getAttribute('resourceType') === 'tile')
    .map((r) => ({
      format: r.getAttribute('format') ?? '',
      template: r.getAttribute('template') ?? '',
    }))
    .filter((r) => isImage(r.format))
    .sort((a, b) => byRank(a.format, b.format));
  const format = children(layer, 'Format')
    .map((f) => text(f))
    .filter(isImage)
    .sort(byRank)[0];
  if (templates.length === 0 && format === undefined) {
    return no('It has no PNG, JPEG or WebP tiles');
  }

  // Of several grids, the first that fits.
  let problem = 'It names no tile grid';
  for (const link of children(layer, 'TileMatrixSetLink')) {
    const grid = grids.get(text(link, 'TileMatrixSet'));
    if (!grid) continue;
    if ('problem' in grid) {
      problem = grid.problem;
      continue;
    }
    const levels = layerLevels(grid, link);
    if ('problem' in levels) {
      problem = levels.problem;
      continue;
    }
    const values: Values = {
      layer: text(layer, 'Identifier'),
      style: text(style, 'Identifier'),
      matrixSet: grid.identifier,
      matrix: levels.template,
      dimensions,
    };
    const candidates = templates.map((t) => fillTemplate(t.template, values));
    if (endpoint && format !== undefined) candidates.push(kvpUrl(endpoint, format, values));
    const urls = candidates.flatMap((u) => (u === null ? [] : [secured(u, base)]));
    const tileUrl = urls.find(
      (u) => /^https:\/\//i.test(u) && [levels.template, '{x}', '{y}'].every((p) => u.includes(p)),
    );
    if (!tileUrl) {
      return no(
        urls.length > 0
          ? 'Its tiles are not served over https'
          : 'The server names no address for its tiles',
      );
    }
    return {
      source: {
        tile_url: tileUrl,
        tile_size: levels.size,
        min_zoom: levels.min,
        max_zoom: levels.max,
        bounds: readBounds(layer),
      },
      problem: null,
    };
  }
  return no(problem);
}

// base is the https URL the document was loaded from. Layers a map cannot
// show are listed with the reason.
export function parseCapabilities(xml: string, base: string): WmtsCapabilities {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const root = doc.documentElement;
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error('The answer is not XML. Is this the address of a WMTS server?');
  }
  if (root.localName === 'ExceptionReport') {
    const reason = text(root, 'Exception', 'ExceptionText');
    throw new Error(`The WMTS server refused the request${reason && `: ${reason}`}`);
  }
  if (/^WMS_Capabilities$|^WMT_MS_Capabilities$/.test(root.localName)) {
    throw new Error('This is a WMS server, not a WMTS server');
  }
  const contents = child(root, 'Contents');
  if (root.localName !== 'Capabilities' || !contents) {
    throw new Error('The answer is not the capabilities of a WMTS server');
  }

  const grids = new Map(
    children(contents, 'TileMatrixSet').map((s) => [text(s, 'Identifier'), readGrid(s)]),
  );
  const endpoint = kvpEndpoint(root);
  const layers = children(contents, 'Layer')
    .map((l) => {
      const identifier = text(l, 'Identifier');
      return {
        identifier,
        title: text(l, 'Title') || identifier,
        description: text(l, 'Abstract'),
        ...readSource(l, grids, endpoint, base),
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title));
  return { provider: text(root, 'ServiceProvider', 'ProviderName'), layers };
}
