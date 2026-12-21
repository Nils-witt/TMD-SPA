import { describe, expect, it } from 'vitest';
import {
  bboxOf,
  bboxesIntersect,
  centerOf,
  circlePolygon,
  distance,
  formatArea,
  formatLength,
  lineLength,
  measure,
  polygonArea,
} from './geometry';

describe('geometry', () => {
  it('measures a degree of latitude', () => {
    expect(distance([0, 0], [0, 1])).toBeCloseTo(111195, -1);
    expect(
      lineLength([
        [0, 0],
        [0, 1],
        [0, 2],
      ]),
    ).toBeCloseTo(2 * 111195, -1);
  });

  it('measures a polygon with a hole', () => {
    const square = (d: number): [number, number][] => [
      [0, 0],
      [d, 0],
      [d, d],
      [0, d],
      [0, 0],
    ];
    const outer = polygonArea([square(0.01)]);
    // About 1.11 km at the equator, squared.
    expect(outer / 1e6).toBeCloseTo(1.236, 2);
    expect(polygonArea([square(0.01), square(0.005)])).toBeCloseTo(outer * 0.75, -3);
  });

  it('finds bbox and center', () => {
    const g = {
      type: 'Polygon' as const,
      coordinates: [
        [
          [0, 0],
          [2, 0],
          [2, 2],
          [0, 2],
          [0, 0],
        ] as [number, number][],
      ],
    };
    expect(bboxOf(g)).toEqual([0, 0, 2, 2]);
    expect(centerOf(g)).toEqual([1, 1]);
    expect(bboxesIntersect([0, 0, 1, 1], [1, 1, 2, 2])).toBe(true);
    expect(bboxesIntersect([0, 0, 1, 1], [1.1, 0, 2, 1])).toBe(false);
  });

  it('formats sizes', () => {
    expect(formatLength(950)).toBe('950 m');
    expect(formatLength(1234)).toBe('1.23 km');
    expect(formatArea(500)).toBe('500 m²');
    expect(formatArea(25000)).toBe('2.50 ha');
    expect(formatArea(3e6)).toBe('3.00 km²');
    expect(measure('point', { type: 'Point', coordinates: [7.1, 50.7] })).toBe('50.70000, 7.10000');
  });
});

describe('circlePolygon', () => {
  it('is a closed ring at the radius', () => {
    const center: [number, number] = [7.1, 50.7];
    const ring = circlePolygon(center, 450, 32);
    expect(ring).toHaveLength(33);
    expect(ring.at(-1)).toEqual(ring[0]);
    for (const p of ring) expect(Math.abs(distance(center, p) - 450)).toBeLessThan(4.5);
  });
});
