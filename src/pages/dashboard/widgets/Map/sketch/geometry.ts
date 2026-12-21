import type { Position, SketchGeometry, SketchKind } from '@/api/sketches';
import { isSketchArea } from '@/api/sketches';

// The mean earth radius WGS84 measurements use (as turf).
const earthRadius = 6371008.8;
const rad = (deg: number) => (deg * Math.PI) / 180;

// The great-circle distance in metres.
export function distance([lon1, lat1]: Position, [lon2, lat2]: Position): number {
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * earthRadius * Math.asin(Math.min(1, Math.sqrt(a)));
}

// A ring of points radiusM from center (closed: the last is the first), for
// drawing a circle on the map, such as the area a unit may be in.
export function circlePolygon([lon, lat]: Position, radiusM: number, points = 64): Position[] {
  const d = radiusM / earthRadius;
  const lat1 = rad(lat);
  const lon1 = rad(lon);
  const ring: Position[] = [];
  for (let i = 0; i < points; i++) {
    const bearing = (2 * Math.PI * i) / points;
    const lat2 = Math.asin(
      Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(bearing),
    );
    const lon2 =
      lon1 +
      Math.atan2(
        Math.sin(bearing) * Math.sin(d) * Math.cos(lat1),
        Math.cos(d) - Math.sin(lat1) * Math.sin(lat2),
      );
    ring.push([(lon2 * 180) / Math.PI, (lat2 * 180) / Math.PI]);
  }
  ring.push(ring[0]!);
  return ring;
}

export function lineLength(coords: readonly Position[]): number {
  let total = 0;
  for (let i = 1; i < coords.length; i++) total += distance(coords[i - 1]!, coords[i]!);
  return total;
}

// A ring's area on the sphere in m² (Chamberlain and Duquette, as turf).
function ringArea(ring: readonly Position[]): number {
  const n = ring.length;
  if (n < 3) return 0;
  let total = 0;
  for (let i = 0; i < n; i++) {
    const [lon1] = ring[i === 0 ? n - 1 : i - 1]!;
    const [, lat2] = ring[i]!;
    const [lon3] = ring[(i + 1) % n]!;
    total += (rad(lon3) - rad(lon1)) * Math.sin(rad(lat2));
  }
  return Math.abs((total * earthRadius * earthRadius) / 2);
}

// The outer ring's area less its holes.
export function polygonArea(rings: readonly (readonly Position[])[]): number {
  if (rings.length === 0) return 0;
  let area = ringArea(rings[0]!);
  for (const hole of rings.slice(1)) area -= ringArea(hole);
  return Math.max(0, area);
}

export function positionsOf(g: SketchGeometry): Position[] {
  switch (g.type) {
    case 'Point':
      return [g.coordinates];
    case 'LineString':
      return g.coordinates;
    case 'Polygon':
      return g.coordinates.flat();
  }
}

export type BBox = [west: number, south: number, east: number, north: number];

export function bboxOf(g: SketchGeometry): BBox {
  let w = Infinity;
  let s = Infinity;
  let e = -Infinity;
  let n = -Infinity;
  for (const [x, y] of positionsOf(g)) {
    w = Math.min(w, x);
    s = Math.min(s, y);
    e = Math.max(e, x);
    n = Math.max(n, y);
  }
  return [w, s, e, n];
}

export function unionBBox(boxes: readonly BBox[]): BBox | null {
  if (boxes.length === 0) return null;
  return boxes.reduce((a, b) => [
    Math.min(a[0], b[0]),
    Math.min(a[1], b[1]),
    Math.max(a[2], b[2]),
    Math.max(a[3], b[3]),
  ]);
}

export const bboxesIntersect = (a: BBox, b: BBox) =>
  a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];

// The mean of the vertices (a ring's closing vertex counted once): where a
// shape's position is shown and the map moves to.
export function centerOf(g: SketchGeometry): Position {
  const pts = g.type === 'Polygon' ? (g.coordinates[0] ?? []).slice(0, -1) : positionsOf(g);
  if (pts.length === 0) return [0, 0];
  const sum = pts.reduce<Position>((acc, [x, y]) => [acc[0] + x, acc[1] + y], [0, 0]);
  return [sum[0] / pts.length, sum[1] / pts.length];
}

export const formatLength = (m: number) =>
  m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`;

export const formatArea = (m2: number) =>
  m2 >= 1e6
    ? `${(m2 / 1e6).toFixed(2)} km²`
    : m2 >= 1e4
      ? `${(m2 / 1e4).toFixed(2)} ha`
      : `${Math.round(m2)} m²`;

export const formatPosition = ([lon, lat]: Position) => `${lat.toFixed(5)}, ${lon.toFixed(5)}`;

// The size the shape panel shows: a line's length, an area's area, a
// point's position.
export function measure(kind: SketchKind, g: SketchGeometry): string {
  if (g.type === 'LineString') return formatLength(lineLength(g.coordinates));
  if (g.type === 'Polygon' && isSketchArea(kind)) return formatArea(polygonArea(g.coordinates));
  return formatPosition(centerOf(g));
}

export function vertexCount(g: SketchGeometry): number {
  return positionsOf(g).length;
}
