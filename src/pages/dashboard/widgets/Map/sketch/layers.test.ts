import { describe, expect, it } from 'vitest';
import { firstSketchLayer, signImageId, sketchFeatures } from './layers';
import type { GroupRow, ShapeRow } from './model';

const shape = (id: string, patch: Partial<ShapeRow> = {}): ShapeRow => ({
  id,
  group_id: null,
  name: id,
  kind: 'point',
  geometry: { type: 'Point', coordinates: [7, 50] },
  color: '#ff0000',
  fill: false,
  fill_opacity: 0.25,
  radius: null,
  sign: null,
  ...patch,
});
const groups: GroupRow[] = [{ id: 'g', parent_id: null, name: 'G' }];
const none = { shapes: [], groups: [] };
const ids = (fc: ReturnType<typeof sketchFeatures>) => fc.features.map((f) => f.id);

describe('sketchFeatures', () => {
  it('leaves out hidden shapes and those in hidden groups', () => {
    const shapes = [shape('a'), shape('b', { group_id: 'g' }), shape('c')];
    expect(ids(sketchFeatures(shapes, groups, { shapes: ['c'], groups: ['g'] }, null))).toEqual([
      'a',
    ]);
  });

  it('leaves out what the editor draws, except signs', () => {
    const sign = { grundzeichen: 'anlass' };
    const shapes = [shape('a'), shape('s', { kind: 'sign', sign })];
    const fc = sketchFeatures(shapes, groups, none, null, new Set(['a', 's']));
    expect(ids(fc)).toEqual(['s']);
    expect(fc.features[0]?.properties).toMatchObject({ image: signImageId(sign) });
  });

  it("draws an area with its opacity, a row from before it with the API's default", () => {
    const area = { kind: 'polygon' as const, fill: true };
    const old = { ...shape('b', area) } as Partial<ShapeRow>;
    delete old.fill_opacity;
    const fc = sketchFeatures(
      [shape('a', { ...area, fill_opacity: 0.6 }), old as ShapeRow],
      groups,
      none,
      null,
    );
    expect(fc.features.map((f) => f.properties?.opacity)).toEqual([0.6, 0.25]);
  });

  it('marks the selected shape', () => {
    const fc = sketchFeatures([shape('a'), shape('b')], groups, none, 'b');
    expect(fc.features.map((f) => f.properties?.selected)).toEqual([false, true]);
  });
});

describe('firstSketchLayer', () => {
  const mapWith = (ids: string[]) => ({
    getStyle: () =>
      ({
        version: 8,
        sources: {},
        layers: ids.map((id) => ({ id, type: 'raster', source: 'x' })),
      }) as never,
  });

  it('names the lowest sketch or editor layer', () => {
    expect(
      firstSketchLayer(mapWith(['base', 'overlay:a', 'sketch-fill', 'sketch-edit-point'])),
    ).toBe('sketch-fill');
    expect(firstSketchLayer(mapWith(['base', 'sketch-edit-polygon', 'sketch-fill']))).toBe(
      'sketch-edit-polygon',
    );
  });

  it('is undefined without a drawing, so overlays go on top', () => {
    expect(firstSketchLayer(mapWith(['base', 'overlay:a']))).toBeUndefined();
  });
});
