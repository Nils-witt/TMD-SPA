import { scopeTypeOf } from '@/api/catalogs';

// Mission scopes nest (parent_id) at most this many levels deep, as the API
// enforces; a top-level scope is level 1. Default is no scope's parent.
export const maxScopeDepth = 5;

// What the tree needs of a scope: the catalog entries and the session
// picker's choices both have it.
export type ScopeNode = { id: string; name: string; type?: unknown; parent_id?: string | null };

const parentOf = (s: ScopeNode) => s.parent_id ?? '';

// The entries below each parent ID ('' for the top level), by name. A scope
// whose parent is not listed (deleted, or not offered) counts as top level.
function childrenOf<T extends ScopeNode>(scopes: readonly T[]): Map<string, T[]> {
  const ids = new Set(scopes.map((s) => s.id));
  const children = new Map<string, T[]>();
  for (const s of scopes) {
    const parent = ids.has(parentOf(s)) ? parentOf(s) : '';
    const list = children.get(parent);
    if (list) list.push(s);
    else children.set(parent, [s]);
  }
  for (const list of children.values()) list.sort((a, b) => a.name.localeCompare(b.name));
  return children;
}

// The scopes in tree order, each with its depth (0 at the top level), for
// indented lists and pickers. Scopes in a cycle, which the API refuses, are
// left out rather than looping.
export function scopeTreeOrder<T extends ScopeNode>(
  scopes: readonly T[],
): { scope: T; depth: number }[] {
  const children = childrenOf(scopes);
  const out: { scope: T; depth: number }[] = [];
  const walk = (parent: string, depth: number) => {
    for (const s of children.get(parent) ?? []) {
      out.push({ scope: s, depth });
      if (depth < maxScopeDepth) walk(s.id, depth + 1);
    }
  };
  walk('', 0);
  return out;
}

// The text an option of a native select is indented by, as options cannot
// be styled.
export const scopeIndent = (depth: number) => '\u00a0\u00a0\u00a0'.repeat(depth);

// The IDs of the scope id and every scope below it.
export function scopeSubtree(scopes: readonly ScopeNode[], id: string): Set<string> {
  const children = childrenOf(scopes);
  const out = new Set<string>([id]);
  const walk = (parent: string) => {
    for (const s of children.get(parent) ?? []) {
      if (out.has(s.id)) continue;
      out.add(s.id);
      walk(s.id);
    }
  };
  walk(id);
  return out;
}

// The level of the scope id: 1 at the top, 0 for an unknown one.
function depthOf(byId: ReadonlyMap<string, ScopeNode>, id: string): number {
  let depth = 0;
  for (let s = byId.get(id); s && depth <= maxScopeDepth; s = byId.get(parentOf(s))) depth++;
  return depth;
}

// The levels the scope id spans with the scopes below it: 1 for a leaf.
function heightOf(scopes: readonly ScopeNode[], id: string): number {
  const children = childrenOf(scopes);
  const height = (parent: string, level: number): number =>
    level > maxScopeDepth
      ? level
      : Math.max(level, ...(children.get(parent) ?? []).map((s) => height(s.id, level + 1)));
  return height(id, 1);
}

// The scopes the scope moving (undefined for a new one) may be put below:
// of its type (any for a new one, which takes its parent's), neither itself
// nor below it, and keeping the tree within maxScopeDepth.
export function scopeParentChoices<T extends ScopeNode>(
  scopes: readonly T[],
  moving?: ScopeNode,
): T[] {
  const byId = new Map<string, ScopeNode>(scopes.map((s) => [s.id, s]));
  const below = moving ? scopeSubtree(scopes, moving.id) : new Set<string>();
  const height = moving ? heightOf(scopes, moving.id) : 1;
  return scopes.filter(
    (s) =>
      !below.has(s.id) &&
      (!moving || scopeTypeOf(s) === scopeTypeOf(moving)) &&
      depthOf(byId, s.id) + height <= maxScopeDepth,
  );
}

// The names from the top-level scope down to the scope id, as "Event ›
// Stage"; the ID of an unknown scope.
export function scopePath(byId: ReadonlyMap<string, ScopeNode>, id: string): string {
  const names: string[] = [];
  for (let s = byId.get(id); s && names.length < maxScopeDepth; s = byId.get(parentOf(s))) {
    names.unshift(s.name);
  }
  return names.length === 0 ? id : names.join(' › ');
}
