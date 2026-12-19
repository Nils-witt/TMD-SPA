import { describe, expect, it } from 'vitest';
import {
  maxScopeDepth,
  type ScopeNode,
  scopeParentChoices,
  scopePath,
  scopeSubtree,
  scopeTreeOrder,
} from './scopeTree';

const scope = (id: string, parent?: string, type?: string): ScopeNode => ({
  id,
  name: id.toUpperCase(),
  parent_id: parent ?? null,
  type,
});

// a › b › c, a › d; e alone; t (training) › u.
const tree = [
  scope('d', 'a'),
  scope('c', 'b'),
  scope('b', 'a'),
  scope('e'),
  scope('a'),
  scope('u', 't', 'training'),
  scope('t', undefined, 'training'),
];

const ids = (list: readonly ScopeNode[]) => list.map((s) => s.id);

describe('scopeTreeOrder', () => {
  it('lists parents before their sub scopes, by name', () => {
    expect(scopeTreeOrder(tree).map(({ scope: s, depth }) => `${s.id}${depth}`)).toEqual([
      'a0',
      'b1',
      'c2',
      'd1',
      'e0',
      't0',
      'u1',
    ]);
  });

  it('shows a scope whose parent is not listed at the top', () => {
    expect(scopeTreeOrder([scope('x', 'gone')]).map((r) => r.depth)).toEqual([0]);
  });
});

describe('scopeSubtree', () => {
  it('holds the scope and everything below it', () => {
    expect([...scopeSubtree(tree, 'a')].sort()).toEqual(['a', 'b', 'c', 'd']);
    expect([...scopeSubtree(tree, 'c')]).toEqual(['c']);
  });
});

describe('scopeParentChoices', () => {
  it('offers any scope to a new one', () => {
    expect(ids(scopeParentChoices(tree))).toEqual(ids(tree));
  });

  it('leaves out the scope itself, those below it, and other types', () => {
    expect(ids(scopeParentChoices(tree, scope('b', 'a'))).sort()).toEqual(['a', 'd', 'e']);
  });

  it('keeps the tree within the depth limit', () => {
    const chain = Array.from({ length: maxScopeDepth }, (_, i) =>
      scope(`l${i + 1}`, i === 0 ? undefined : `l${i}`),
    );
    // The deepest level takes no new scope.
    expect(ids(scopeParentChoices(chain))).not.toContain(`l${maxScopeDepth}`);
    // A scope with one level below it fits under level 3 at most.
    const withChild = [...chain, scope('m'), scope('n', 'm')];
    expect(ids(scopeParentChoices(withChild, scope('m')))).toEqual(['l1', 'l2', 'l3']);
  });
});

describe('scopePath', () => {
  const byId = new Map(tree.map((s) => [s.id, s]));

  it('names the scopes from the top down', () => {
    expect(scopePath(byId, 'c')).toBe('A › B › C');
    expect(scopePath(byId, 'e')).toBe('E');
  });

  it('falls back to the ID', () => {
    expect(scopePath(byId, 'gone')).toBe('gone');
  });
});
