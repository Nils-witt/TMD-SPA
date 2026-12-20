import { request } from './client';
import type { EntityMeta } from './entity';
import { listFetcher } from './list';
import { useResource } from './resource';

// The tactical sketch of the session's mission scope: shapes and DV 102 signs
// drawn on the map, in a tree of groups. The API keeps one sketch per scope
// (Global without one) and picks it from the session, so no path names it.
// Shapes and groups are replicated (replica.ts, tables sketch_shapes and
// sketch_groups); history and timeline are resources kept for offline use.

export const sketchKinds = [
  'point',
  'line',
  'polygon',
  'rectangle',
  'circle',
  'freehand',
  'sign',
] as const;
export type SketchKind = (typeof sketchKinds)[number];

// Kinds stored as a Polygon, which may be filled.
export const isSketchArea = (k: SketchKind) =>
  k === 'polygon' || k === 'rectangle' || k === 'circle' || k === 'freehand';

// What the API stores when a write leaves the opacity out.
export const defaultFillOpacity = 0.25;

// Rows replicated, and snapshots taken, before the opacity existed lack it.
export const fillOpacityOf = (s: { fill_opacity?: number }) =>
  typeof s.fill_opacity === 'number' ? s.fill_opacity : defaultFillOpacity;

export type Position = [number, number];
export type SketchGeometry =
  | { type: 'Point'; coordinates: Position }
  | { type: 'LineString'; coordinates: Position[] }
  | { type: 'Polygon'; coordinates: Position[][] };

// A taktische-zeichen description; the API keeps only these parts.
export type SignSpec = Partial<Record<SignPart, string>>;

// The parts the API keeps, with their maximum length.
export const signPartLimits = {
  grundzeichen: 64,
  organisation: 64,
  fachaufgabe: 64,
  einheit: 64,
  verwaltungsstufe: 64,
  funktion: 64,
  symbol: 64,
  text: 12,
  name: 24,
  typ: 24,
  organisationName: 24,
  farbe: 32,
} as const;
export type SignPart = keyof typeof signPartLimits;

export type SketchShapeInput = {
  group_id: string | null;
  name: string;
  kind: SketchKind;
  geometry: SketchGeometry;
  // "#rrggbb", lower case.
  color: string;
  // Areas only.
  fill: boolean;
  // How opaque an area's fill is drawn, 0 to 1. Optional on writes for older
  // clients; rows replicated before it existed lack it (defaultFillOpacity).
  fill_opacity: number;
  // A circle's radius in metres, null for other kinds.
  radius: number | null;
  // Signs only.
  sign: SignSpec | null;
};

// scope_id: the scope whose sketch holds the row, null for Global; absent
// from an older API and from rows replicated before it.
export type SketchShape = EntityMeta & SketchShapeInput & { id: string; scope_id?: string | null };

export type SketchGroupInput = { parent_id: string | null; name: string };
export type SketchGroup = EntityMeta & SketchGroupInput & { id: string; scope_id?: string | null };

// What a history entry or timeline point lists: an action on a shape or group.
export type SketchChange = { action: string; id: string; name: string };

export type SketchHistoryEntry = {
  id: string;
  // created, moved, reshaped, recoloured, filled, unfilled, opacity_changed, renamed,
  // sign_changed, grouped, deleted, group_created, group_renamed,
  // group_moved, group_deleted, cleared, changeset, changes.
  action: string;
  description: string;
  changes: SketchChange[];
  created_at: string;
  created_by: string;
  updated_at: string;
};

export type SketchTimelinePoint = {
  id: string;
  description: string;
  changes: SketchChange[];
  // A committed change group, which later changes never merge into.
  sealed: boolean;
  shape_count: number;
  group_count: number;
  created_at: string;
  created_by: string;
  updated_at: string;
};

// A snapshot's shapes and groups carry no created/updated fields.
export type SketchSnapshot = {
  shapes: (SketchShapeInput & { id: string })[];
  groups: (SketchGroupInput & { id: string })[];
};
export type SketchTimelineDetail = SketchTimelinePoint & { snapshot: SketchSnapshot };

export type SketchOp =
  | { op: 'put_shape'; id: string; shape: SketchShapeInput }
  | { op: 'delete_shape'; id: string }
  | { op: 'put_group'; id: string; group: SketchGroupInput }
  | { op: 'delete_group'; id: string };

// The wire form of an op: a put carries its id inside the shape or group.
export function toWireOp(o: SketchOp) {
  switch (o.op) {
    case 'put_shape':
      return { op: o.op, shape: { ...o.shape, id: o.id } };
    case 'put_group':
      return { op: o.op, group: { ...o.group, id: o.id } };
    default:
      return o;
  }
}

export const maxSketchNameLength = 200;
export const maxSketchGroupNameLength = 80;
export const maxSketchDescriptionLength = 500;
export const maxSketchOps = 2000;
export const maxSketchVertices = 10000;

export const sketchShapesPath = '/api/v1/sketch-shapes';
export const sketchGroupsPath = '/api/v1/sketch-groups';
export const sketchHistoryPath = '/api/v1/sketch-history';
export const sketchTimelinePath = '/api/v1/sketch-timeline';
const sketchClearPath = '/api/v1/sketch-clear';
const sketchChangesetsPath = '/api/v1/sketch-changesets';

const itemPath = (base: string, id: string) => `${base}/${encodeURIComponent(id)}`;
export const sketchTimelinePointPath = (id: string) => itemPath(sketchTimelinePath, id);

// The API answers 412 when the stored row changed since `updated_at`.
const ifMatch = (updatedAt: string | undefined): Record<string, string> =>
  updatedAt ? { 'If-Match': `"${updatedAt}"` } : {};

const fetchHistory = listFetcher<SketchHistoryEntry>('sketch_history');
const fetchTimeline = listFetcher<SketchTimelinePoint>('sketch_timeline');

// Kept in the resources store, so both show offline.
export const useSketchHistory = (enabled = true) =>
  useResource<SketchHistoryEntry[]>(enabled ? sketchHistoryPath : null, fetchHistory, {
    persist: true,
  });
export const useSketchTimeline = (enabled = true) =>
  useResource<SketchTimelinePoint[]>(enabled ? sketchTimelinePath : null, fetchTimeline, {
    persist: true,
  });

const fetchSubShapes = listFetcher<SketchShape>('sketch_shapes');
const fetchSubGroups = listFetcher<SketchGroup>('sketch_groups');
// The sketches of the session scope's sub scopes, read-only: resources, not
// replicated, so they never mix with the scope's own rows. The sketch events
// reload them too, as their paths start with the tables'.
export const useSubScopeSketch = (enabled: boolean) => ({
  shapes: useResource<SketchShape[]>(
    enabled ? `${sketchShapesPath}?sub_scopes=true` : null,
    fetchSubShapes,
    { persist: true },
  ),
  groups: useResource<SketchGroup[]>(
    enabled ? `${sketchGroupsPath}?sub_scopes=true` : null,
    fetchSubGroups,
    { persist: true },
  ),
});

const fetchPoint = (path: string) => request<SketchTimelineDetail>(path);
// A point read once stays in the resources store, so stepping back works
// offline too. Points never change, except the latest while it merges.
export const useSketchTimelinePoint = (id: string | null) =>
  useResource<SketchTimelineDetail>(id ? sketchTimelinePointPath(id) : null, fetchPoint, {
    persist: true,
  });

export type SketchState = { sketch_shapes: SketchShape[]; sketch_groups: SketchGroup[] };

export const sketchesApi = {
  // Creates the shape with the client's id (201) or replaces it (200); pass
  // the stored row's updated_at when replacing.
  putShape: (id: string, shape: SketchShapeInput, updatedAt?: string) =>
    request<SketchShape>(itemPath(sketchShapesPath, id), {
      method: 'PUT',
      body: JSON.stringify(shape),
      headers: ifMatch(updatedAt),
    }),
  deleteShape: (id: string) => request<void>(itemPath(sketchShapesPath, id), { method: 'DELETE' }),
  putGroup: (id: string, group: SketchGroupInput, updatedAt?: string) =>
    request<SketchGroup>(itemPath(sketchGroupsPath, id), {
      method: 'PUT',
      body: JSON.stringify(group),
      headers: ifMatch(updatedAt),
    }),
  // The group's shapes and subgroups move to its parent.
  deleteGroup: (id: string) => request<void>(itemPath(sketchGroupsPath, id), { method: 'DELETE' }),
  // Deletes every shape and group.
  clear: () => request<void>(sketchClearPath, { method: 'POST' }),
  // Applies a change group's operations at once, all or none; answers the
  // whole sketch afterwards.
  commit: (description: string, ops: SketchOp[]) =>
    request<SketchState>(sketchChangesetsPath, {
      method: 'POST',
      body: JSON.stringify({ description, ops: ops.map(toWireOp) }),
    }),
  clearHistory: () => request<void>(sketchHistoryPath, { method: 'DELETE' }),
};

// A UUID v7: ids sort by drawing time, as the replica sorts rows by id.
export function uuidv7(now = Date.now()): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  let ms = now;
  for (let i = 5; i >= 0; i--) {
    b[i] = ms % 256;
    ms = Math.floor(ms / 256);
  }
  b[6] = (b[6]! & 0x0f) | 0x70;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// Drops the parts the API would drop, and cuts the rest to their limits.
export function normalizeSign(spec: Record<string, unknown>): SignSpec {
  const out: SignSpec = {};
  for (const [k, max] of Object.entries(signPartLimits) as [SignPart, number][]) {
    const v = spec[k];
    if (typeof v !== 'string' || v.trim() === '') continue;
    out[k] = Array.from(v).slice(0, max).join('');
  }
  return out;
}

export const sketchKindLabels: Record<SketchKind, string> = {
  point: 'Point',
  line: 'Line',
  polygon: 'Polygon',
  rectangle: 'Rectangle',
  circle: 'Circle',
  freehand: 'Freehand',
  sign: 'Tactical sign',
};

export const sketchActionLabels: Record<string, string> = {
  created: 'Created',
  moved: 'Moved',
  reshaped: 'Reshaped',
  recoloured: 'Recoloured',
  filled: 'Filled',
  unfilled: 'Unfilled',
  opacity_changed: 'Opacity changed',
  renamed: 'Renamed',
  sign_changed: 'Sign changed',
  grouped: 'Grouped',
  deleted: 'Deleted',
  group_created: 'Group created',
  group_renamed: 'Group renamed',
  group_moved: 'Group moved',
  group_deleted: 'Group deleted',
  cleared: 'Cleared',
  changeset: 'Change group',
  changes: 'Changes',
};
