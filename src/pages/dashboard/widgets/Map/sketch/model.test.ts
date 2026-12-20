import { describe, expect, it } from 'vitest';
import type { SketchOp } from '@/api/sketches';
import {
  ancestors,
  applyOps,
  canMoveGroup,
  groupTree,
  type GroupRow,
  isGroupHidden,
  isShapeHidden,
  nextShapeName,
  pushOp,
  type ShapeRow,
  type SketchView,
  scopeFolderId,
  scopeOfFolder,
  withHiddenFolders,
  withSubScopes,
} from './model';

const shape = (id: string, group: string | null = null, name = id): ShapeRow => ({
  id,
  group_id: group,
  name,
  kind: 'point',
  geometry: { type: 'Point', coordinates: [7, 50] },
  color: '#ff0000',
  fill: false,
  fill_opacity: 0.25,
  radius: null,
  sign: null,
});
const group = (id: string, parent: string | null = null, name = id): GroupRow => ({
  id,
  parent_id: parent,
  name,
});

describe('applyOps', () => {
  it('lifts a deleted group’s contents to its parent', () => {
    const view: SketchView = {
      groups: [group('a'), group('b', 'a'), group('c', 'b')],
      shapes: [shape('s1', 'b'), shape('s2', 'c')],
    };
    const out = applyOps(view, [{ op: 'delete_group', id: 'b' }]);
    expect(out.groups.map((g) => [g.id, g.parent_id])).toEqual([
      ['a', null],
      ['c', 'a'],
    ]);
    expect(out.shapes.map((s) => [s.id, s.group_id])).toEqual([
      ['s1', 'a'],
      ['s2', 'c'],
    ]);
  });

  it('keeps updated_at when replacing a shape', () => {
    const view: SketchView = { groups: [], shapes: [{ ...shape('s'), updated_at: 't' }] };
    const out = applyOps(view, [{ op: 'put_shape', id: 's', shape: { ...shape('s'), name: 'n' } }]);
    expect(out.shapes[0]).toMatchObject({ name: 'n', updated_at: 't' });
  });
});

describe('pushOp', () => {
  const put = (id: string, name: string): SketchOp => ({
    op: 'put_shape',
    id,
    shape: { ...shape(id), name },
  });

  it('keeps only the last operation per shape, at the end', () => {
    let ops = pushOp([], put('a', '1'), true);
    ops = pushOp(ops, put('b', '1'), true);
    ops = pushOp(ops, put('a', '2'), true);
    expect(ops.map((o) => [o.id, o.op === 'put_shape' && o.shape.name])).toEqual([
      ['b', '1'],
      ['a', '2'],
    ]);
  });

  it('drops a shape created and deleted in the group', () => {
    const ops = pushOp([put('a', '1')], { op: 'delete_shape', id: 'a' }, true);
    expect(ops).toEqual([]);
  });

  it('keeps the delete of a stored shape', () => {
    const ops = pushOp([put('a', '1')], { op: 'delete_shape', id: 'a' }, false);
    expect(ops).toEqual([{ op: 'delete_shape', id: 'a' }]);
  });

  it('tells shapes and groups apart', () => {
    const ops = pushOp([{ op: 'put_group', id: 'x', group: group('x') }], put('x', '1'), true);
    expect(ops).toHaveLength(2);
  });
});

describe('groups', () => {
  const groups = [group('a'), group('b', 'a'), group('c', 'b'), group('d')];

  it('lists ancestors and stops on a cycle', () => {
    expect(ancestors(groups, 'c')).toEqual(['c', 'b', 'a']);
    expect(ancestors([group('x', 'y'), group('y', 'x')], 'x')).toEqual(['x', 'y']);
    expect(ancestors(groups, null)).toEqual([]);
  });

  it('refuses moving a group into itself or below it', () => {
    expect(canMoveGroup(groups, 'a', 'c')).toBe(false);
    expect(canMoveGroup(groups, 'a', 'a')).toBe(false);
    expect(canMoveGroup(groups, 'c', 'd')).toBe(true);
    expect(canMoveGroup(groups, 'c', null)).toBe(true);
  });

  it('hides what a hidden group contains', () => {
    const hidden = { shapes: ['s9'], groups: ['b'] };
    expect(isShapeHidden(hidden, groups, shape('s1', 'c'))).toBe(true);
    expect(isShapeHidden(hidden, groups, shape('s2', 'a'))).toBe(false);
    expect(isShapeHidden(hidden, groups, shape('s9'))).toBe(true);
    expect(isGroupHidden(hidden, groups, 'c')).toBe(true);
    expect(isGroupHidden(hidden, groups, 'a')).toBe(false);
  });

  it('builds a tree sorted by name, orphans at the top', () => {
    const tree = groupTree({
      groups: [group('g2', null, 'Zug 10'), group('g1', null, 'Zug 2'), group('g3', 'gone')],
      shapes: [shape('s1', 'g1', 'b'), shape('s2', 'g1', 'a'), shape('s3', 'gone')],
    });
    expect(tree.groups.map((n) => n.group.name)).toEqual(['g3', 'Zug 2', 'Zug 10']);
    expect(tree.groups[1]!.shapes.map((s) => s.name)).toEqual(['a', 'b']);
    expect(tree.shapes.map((s) => s.id)).toEqual(['s3']);
  });
});

describe('nextShapeName', () => {
  it('takes the next free number', () => {
    expect(
      nextShapeName([shape('1', null, 'Polygon 1'), shape('2', null, 'Polygon 3')], 'polygon'),
    ).toBe('Polygon 2');
    expect(nextShapeName([], 'line')).toBe('Line 1');
  });
});

describe('withSubScopes', () => {
  const own: SketchView = { shapes: [shape('o1')], groups: [group('g0')] };
  const scopes = [
    { id: 'a', name: 'Stage', parent_id: 'top' },
    { id: 'b', name: 'Backstage', parent_id: 'a' },
    { id: 'c', name: 'Empty', parent_id: 'top' },
  ];

  it('leaves the view alone without sub-scope rows', () => {
    const out = withSubScopes(own, { shapes: [], groups: [] }, scopes);
    expect(out.view).toBe(own);
    expect(out.foreign.size).toBe(0);
  });

  it('files rows in nested scope folders, only those holding something', () => {
    const out = withSubScopes(
      own,
      {
        shapes: [
          { ...shape('s1'), scope_id: 'b' },
          { ...shape('s2', 'gb'), scope_id: 'b' },
        ],
        groups: [{ ...group('gb'), scope_id: 'b' }],
      },
      scopes,
    );
    const tree = groupTree(out.view);
    expect(tree.groups.map((n) => n.group.id)).toEqual(['g0', scopeFolderId('a')]);
    const stage = tree.groups[1]!;
    expect(stage.group.name).toBe('Stage');
    expect(stage.groups.map((n) => n.group.id)).toEqual([scopeFolderId('b')]);
    const backstage = stage.groups[0]!;
    expect(backstage.groups.map((n) => n.group.id)).toEqual(['gb']);
    expect(backstage.groups[0]!.shapes.map((s) => s.id)).toEqual(['s2']);
    expect(backstage.shapes.map((s) => s.id)).toEqual(['s1']);
    expect([...out.foreign].toSorted()).toEqual(
      ['gb', 's1', 's2', scopeFolderId('a'), scopeFolderId('b')].toSorted(),
    );
    expect(out.foreign.has('o1')).toBe(false);
  });

  it('puts the rows of a scope missing from the catalog in a folder at the top', () => {
    const out = withSubScopes(own, { shapes: [{ ...shape('s1'), scope_id: 'x' }], groups: [] }, []);
    const folder = out.view.groups.find((g) => g.id === scopeFolderId('x'));
    expect(folder).toMatchObject({ parent_id: null, name: 'Sub scope' });
  });
});

describe('withHiddenFolders', () => {
  const view: SketchView = {
    shapes: [],
    groups: [group('g1'), group(scopeFolderId('a')), group(scopeFolderId('b'))],
  };

  it('hides the folders of the scopes not shown', () => {
    const hidden = withHiddenFolders({ shapes: [], groups: ['g1'] }, view, ['b']);
    expect(hidden.groups).toEqual(['g1', scopeFolderId('a')]);
    expect(isGroupHidden(hidden, view.groups, scopeFolderId('b'))).toBe(false);
  });

  it('tells a folder id from a group id', () => {
    expect(scopeOfFolder(scopeFolderId('a'))).toBe('a');
    expect(scopeOfFolder('g1')).toBeNull();
  });
});
