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

// scopes: the sub scopes whose folders are shown, as they start hidden
// (withHiddenFolders).
export type Hidden = {
  shapes: readonly string[];
  groups: readonly string[];
  scopes?: readonly string[];
};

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

// The sub scopes' sketches show as folders, one per sub scope, below the
// scope's own groups. Their ids carry this prefix, which no uuid has.
const scopeFolderPrefix = 'scope:';
export const scopeFolderId = (scope: string) => scopeFolderPrefix + scope;
export const scopeOfFolder = (id: string): string | null =>
  id.startsWith(scopeFolderPrefix) ? id.slice(scopeFolderPrefix.length) : null;

type Scoped = { scope_id?: string | null };
export type SubScopeRows = {
  shapes: readonly (ShapeRow & Scoped)[];
  groups: readonly (GroupRow & Scoped)[];
};
export type SubScope = { id: string; name: string; parent_id?: string | null };

// view with the sub scopes' rows in their scope's folder, nested as the
// scopes are; a folder shows only when it or one below it holds something.
// foreign: the ids of what is not the scope's own and so stays read-only.
export function withSubScopes(
  view: SketchView,
  sub: SubScopeRows,
  scopes: readonly SubScope[],
): { view: SketchView; foreign: ReadonlySet<string> } {
  if (sub.shapes.length === 0 && sub.groups.length === 0) return { view, foreign: new Set() };
  const byId = new Map(scopes.map((s) => [s.id, s]));
  const folders = new Map<string, GroupRow>();
  const addFolder = (scope: string) => {
    // Stops on a scope already added, which also ends a cycle.
    for (let id: string | null = scope; id !== null && !folders.has(id);) {
      const s = byId.get(id);
      const parent = s?.parent_id && byId.has(s.parent_id) ? s.parent_id : null;
      folders.set(id, {
        id: scopeFolderId(id),
        parent_id: parent === null ? null : scopeFolderId(parent),
        // A scope missing from the catalog (deleted, not loaded yet).
        name: s?.name ?? 'Sub scope',
      });
      id = parent;
    }
  };
  const groupIds = new Set(sub.groups.map((g) => g.id));
  // A row of Global (no scope) never comes, as Global has no sub scopes.
  const folderOf = (r: Scoped) => (r.scope_id ? scopeFolderId(r.scope_id) : null);
  const groups = sub.groups.map((g) => {
    if (g.scope_id) addFolder(g.scope_id);
    return g.parent_id !== null && groupIds.has(g.parent_id) ? g : { ...g, parent_id: folderOf(g) };
  });
  const shapes = sub.shapes.map((s) => {
    if (s.scope_id) addFolder(s.scope_id);
    return s.group_id !== null && groupIds.has(s.group_id) ? s : { ...s, group_id: folderOf(s) };
  });
  const folderRows = [...folders.values()];
  const foreign = new Set<string>([
    ...folderRows.map((f) => f.id),
    ...groups.map((g) => g.id),
    ...shapes.map((s) => s.id),
  ]);
  return {
    view: {
      shapes: [...view.shapes, ...shapes],
      groups: [...view.groups, ...folderRows, ...groups],
    },
    foreign,
  };
}

// The sub scopes' folders start hidden: hidden plus every folder of view not
// among shownScopes.
export function withHiddenFolders(
  hidden: Hidden,
  view: SketchView,
  shownScopes: readonly string[],
): Hidden {
  const folders = view.groups
    .map((g) => g.id)
    .filter((id) => {
      const scope = scopeOfFolder(id);
      return scope !== null && !shownScopes.includes(scope);
    });
  return folders.length === 0 ? hidden : { ...hidden, groups: [...hidden.groups, ...folders] };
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
