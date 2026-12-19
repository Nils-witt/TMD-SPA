import {
  type SketchGroupInput,
  type SketchKind,
  type SketchOp,
  type SketchShapeInput,
  fillOpacityOf,
  sketchKindLabels,
} from '@/api/sketches';

// What the map and the panels show: the stored rows (or a timeline
// snapshot's), with an open change group's edits applied. Rows not yet sent
// have no updated_at.
export type ShapeRow = SketchShapeInput & { id: string; updated_at?: string };
export type GroupRow = SketchGroupInput & { id: string; updated_at?: string };
export type SketchView = { shapes: readonly ShapeRow[]; groups: readonly GroupRow[] };

// The parent a deleted group's contents move to, as the API does.
function liftGroup(view: SketchView, id: string): SketchView {
  const parent = view.groups.find((g) => g.id === id)?.parent_id ?? null;
  return {
    shapes: view.shapes.map((s) => (s.group_id === id ? { ...s, group_id: parent } : s)),
    groups: view.groups
      .filter((g) => g.id !== id)
      .map((g) => (g.parent_id === id ? { ...g, parent_id: parent } : g)),
  };
}

function upsert<T extends { id: string }>(rows: readonly T[], row: T): T[] {
  const i = rows.findIndex((r) => r.id === row.id);
  if (i < 0) return [...rows, row];
  const out = rows.slice();
  out[i] = row;
  return out;
}

export function applyOp(view: SketchView, op: SketchOp): SketchView {
  switch (op.op) {
    case 'put_shape': {
      const old = view.shapes.find((s) => s.id === op.id);
      return { ...view, shapes: upsert(view.shapes, { ...old, ...op.shape, id: op.id }) };
    }
    case 'delete_shape':
      return { ...view, shapes: view.shapes.filter((s) => s.id !== op.id) };
    case 'put_group': {
      const old = view.groups.find((g) => g.id === op.id);
      return { ...view, groups: upsert(view.groups, { ...old, ...op.group, id: op.id }) };
    }
    case 'delete_group':
      return liftGroup(view, op.id);
  }
}

export const applyOps = (view: SketchView, ops: readonly SketchOp[]) => ops.reduce(applyOp, view);

// Adds op to a change group. Only the last operation on a shape or group
// counts, so an earlier one is dropped: dragging a shape often keeps the group
// short, and the new one goes to the end, after the groups it may refer to.
// Deleting what the group created leaves nothing (createdHere).
export function pushOp(ops: readonly SketchOp[], op: SketchOp, createdHere: boolean): SketchOp[] {
  const isShape = op.op.endsWith('_shape');
  const rest = ops.filter((o) => o.id !== op.id || o.op.endsWith('_shape') !== isShape);
  if (op.op.startsWith('delete') && createdHere) return rest;
  return [...rest, op];
}

// Whether the shape or group with id was created in the change group, so
// deleting it needs no operation.
export const createdInOps = (base: SketchView, id: string) =>
  !base.shapes.some((s) => s.id === id) && !base.groups.some((g) => g.id === id);

// The group ids from id up to the root, id first. Stops on a cycle, which
// the API never stores.
export function ancestors(groups: readonly GroupRow[], id: string | null): string[] {
  const byId = new Map(groups.map((g) => [g.id, g]));
  const out: string[] = [];
  for (let cur = id; cur !== null && !out.includes(cur); cur = byId.get(cur)?.parent_id ?? null) {
    if (!byId.has(cur)) break;
    out.push(cur);
  }
  return out;
}

// Whether group may move into target (null: the top level): never into
// itself or one of its subgroups.
export const canMoveGroup = (groups: readonly GroupRow[], group: string, target: string | null) =>
  target === null || !ancestors(groups, target).includes(group);

export type Hidden = { shapes: readonly string[]; groups: readonly string[] };

// Hiding a group hides everything in it, subgroups included.
export function isShapeHidden(hidden: Hidden, groups: readonly GroupRow[], s: ShapeRow): boolean {
  if (hidden.shapes.includes(s.id)) return true;
  return ancestors(groups, s.group_id).some((g) => hidden.groups.includes(g));
}

export const isGroupHidden = (hidden: Hidden, groups: readonly GroupRow[], id: string) =>
  ancestors(groups, id).some((g) => hidden.groups.includes(g));

export type GroupNode = { group: GroupRow; groups: GroupNode[]; shapes: ShapeRow[] };
export type GroupTree = { groups: GroupNode[]; shapes: ShapeRow[] };

const byName = (a: { name: string }, b: { name: string }) =>
  a.name.localeCompare(b.name, undefined, { numeric: true });

// Groups and shapes by name; a group whose parent is gone sits at the top.
export function groupTree(view: SketchView): GroupTree {
  const ids = new Set(view.groups.map((g) => g.id));
  const parentOf = (p: string | null) => (p !== null && ids.has(p) ? p : null);
  const build = (parent: string | null): GroupTree => ({
    groups: view.groups
      .filter((g) => parentOf(g.parent_id) === parent && g.id !== parent)
      .toSorted(byName)
      .map((group) => ({ group, ...build(group.id) })),
    shapes: view.shapes.filter((s) => parentOf(s.group_id) === parent).toSorted(byName),
  });
  return build(null);
}

// A name for a new shape: its kind and the next free number, "Polygon 2".
export function nextShapeName(shapes: readonly ShapeRow[], kind: SketchKind): string {
  const label = sketchKindLabels[kind];
  const used = new Set(shapes.map((s) => s.name));
  for (let n = 1; ; n++) {
    const name = `${label} ${n}`;
    if (!used.has(name)) return name;
  }
}

export const toShapeInput = (s: ShapeRow): SketchShapeInput => ({
  group_id: s.group_id,
  name: s.name,
  kind: s.kind,
  geometry: s.geometry,
  color: s.color,
  fill: s.fill,
  fill_opacity: fillOpacityOf(s),
  radius: s.radius,
  sign: s.sign,
});

export const toGroupInput = (g: GroupRow): SketchGroupInput => ({
  parent_id: g.parent_id,
  name: g.name,
});
