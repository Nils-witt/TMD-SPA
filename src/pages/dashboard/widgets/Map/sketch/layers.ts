import type { Feature, FeatureCollection, Geometry } from 'geojson';
import type { ExpressionSpecification, GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import { type SignSpec, fillOpacityOf } from '@/api/sketches';
import type { GroupRow, Hidden, ShapeRow } from './model';
import { isShapeHidden } from './model';
import { signKey, signUrl } from './signs';

const source = 'sketch';
export const sketchLayerIds = [
  'sketch-fill',
  'sketch-line',
  'sketch-point',
  'sketch-sign',
] as const;
// The editor draws above these, the mission pins and units above all.

// The lowest drawing layer, the sketch's or the editor's (prefixId
// 'sketch-edit'): overlays go below it, so the drawing stays on top of them
// whichever is added last.
export function firstSketchLayer(map: Pick<MapLibreMap, 'getStyle'>): string | undefined {
  return map.getStyle()?.layers?.find((l) => l.id.startsWith('sketch-'))?.id;
}

export const signImageId = (spec: SignSpec) => `sketch-sign:${signKey(spec)}`;

type SketchFeature = Feature<Geometry, Record<string, string | number | boolean>>;

// The shapes the map shows. omit: those the editor draws itself; a sign
// keeps its image while the editor moves its point.
export function sketchFeatures(
  shapes: readonly ShapeRow[],
  groups: readonly GroupRow[],
  hidden: Hidden,
  selectedId: string | null,
  omit: ReadonlySet<string> = new Set(),
): FeatureCollection {
  const features: SketchFeature[] = [];
  for (const s of shapes) {
    if (isShapeHidden(hidden, groups, s)) continue;
    if (s.kind !== 'sign' && omit.has(s.id)) continue;
    const properties: SketchFeature['properties'] = {
      id: s.id,
      kind: s.kind,
      color: s.color,
      fill: s.fill,
      opacity: fillOpacityOf(s),
      selected: s.id === selectedId,
    };
    if (s.kind === 'sign' && s.sign) properties.image = signImageId(s.sign);
    features.push({ type: 'Feature', id: s.id, geometry: s.geometry, properties });
  }
  return { type: 'FeatureCollection', features };
}

// Added again after each style change, which drops sources and layers.
export function ensureSketchLayers(map: MapLibreMap) {
  if (map.getSource(source)) return;
  map.addSource(source, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  const color: ExpressionSpecification = ['get', 'color'];
  map.addLayer({
    id: 'sketch-fill',
    type: 'fill',
    source,
    filter: ['all', ['==', ['geometry-type'], 'Polygon'], ['get', 'fill']],
    paint: { 'fill-color': color, 'fill-opacity': ['get', 'opacity'] },
  });
  map.addLayer({
    id: 'sketch-line',
    type: 'line',
    source,
    filter: ['in', ['geometry-type'], ['literal', ['Polygon', 'LineString']]],
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: {
      'line-color': color,
      'line-width': ['case', ['get', 'selected'], 5, 3],
    },
  });
  map.addLayer({
    id: 'sketch-point',
    type: 'circle',
    source,
    filter: ['==', ['get', 'kind'], 'point'],
    paint: {
      'circle-color': color,
      'circle-radius': ['case', ['get', 'selected'], 8, 6],
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': 2,
    },
  });
  map.addLayer({
    id: 'sketch-sign',
    type: 'symbol',
    source,
    filter: ['all', ['==', ['get', 'kind'], 'sign'], ['has', 'image']],
    layout: {
      'icon-image': ['get', 'image'],
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
      'icon-size': ['case', ['get', 'selected'], 1.2, 1],
    },
  });
}

// Signs are drawn 48 CSS pixels high, rendered sharp for high density
// screens.
const signHeight = 48;
const signScale = 2;

async function rasterize(url: string): Promise<ImageData | null> {
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
  } catch {
    return null;
  }
  const h = signHeight * signScale;
  const w = Math.max(1, Math.round((img.naturalWidth / Math.max(1, img.naturalHeight)) * h));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}

const rasters = new Map<string, Promise<ImageData | null>>();

// Adds the images of the signs the map lacks; resolves once they are there,
// so the data set next finds them.
export async function ensureSignImages(map: MapLibreMap, specs: readonly SignSpec[]) {
  await Promise.all(
    specs.map(async (spec) => {
      const id = signImageId(spec);
      if (map.hasImage(id)) return;
      const url = signUrl(spec);
      if (!url) return;
      let raster = rasters.get(id);
      if (!raster) {
        raster = rasterize(url);
        rasters.set(id, raster);
      }
      const data = await raster;
      if (data && !map.hasImage(id)) map.addImage(id, data, { pixelRatio: signScale });
    }),
  );
}

export function setSketchData(map: MapLibreMap, data: FeatureCollection) {
  (map.getSource(source) as GeoJSONSource | undefined)?.setData(data);
}
