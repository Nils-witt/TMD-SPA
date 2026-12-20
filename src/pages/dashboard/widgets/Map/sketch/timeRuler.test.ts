import { describe, expect, it } from 'vitest';
import {
  MIN_SPAN,
  lastAtOrBefore,
  nearby,
  nextLevel,
  pxPerMinute,
  snapToStep,
  spanText,
  stepFor,
  stepText,
  ticks,
  toMinutes,
} from './timeRuler';

const local = (y: number, mo: number, d: number, h = 0, mi = 0) =>
  toMinutes(new Date(y, mo - 1, d, h, mi).getTime());

describe('stepFor', () => {
  it('picks the finest step whose ticks keep apart', () => {
    expect(stepFor(pxPerMinute(600, 1))).toBe(1); // 10 px a minute
    expect(stepFor(pxPerMinute(600, 6))).toBe(15); // 1.67 px a minute
    expect(stepFor(pxPerMinute(600, 24))).toBe(30);
    expect(stepFor(pxPerMinute(600, 336))).toBe(360);
  });
});

describe('snapToStep', () => {
  it('rounds to the local clock', () => {
    expect(snapToStep(local(2026, 12, 20, 14, 7), 15)).toBe(local(2026, 12, 20, 14, 0));
    expect(snapToStep(local(2026, 12, 20, 14, 8), 15)).toBe(local(2026, 12, 20, 14, 15));
    expect(snapToStep(local(2026, 12, 20, 13, 0), 1440)).toBe(local(2026, 12, 21));
  });
});

describe('ticks', () => {
  const pos = local(2026, 12, 20, 23, 0);
  const all = ticks(pos, 600, 6);

  it('spans the tape with the playhead in the middle', () => {
    expect(all.length).toBeGreaterThan(20);
    expect(all.every((t) => t.x > -100 && t.x < 700)).toBe(true);
    const under = all.find((t) => t.t === pos);
    expect(under?.x).toBe(300);
    expect(under?.level).toBe('hour');
  });

  it('marks midnight as a day and labels it', () => {
    const midnight = all.find((t) => t.t === local(2026, 12, 21));
    expect(midnight).toMatchObject({ level: 'day', label: true });
  });

  it('keeps labels apart', () => {
    const labelled = all.filter((t) => t.label);
    const gaps = labelled.slice(1).map((t, i) => t.x - (labelled[i]?.x ?? -Infinity));
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(72);
  });
});

describe('lastAtOrBefore', () => {
  const times = [10, 20, 30];
  it('finds the state in effect', () => {
    expect(lastAtOrBefore(times, 5)).toBe(-1);
    expect(lastAtOrBefore(times, 10)).toBe(0);
    expect(lastAtOrBefore(times, 29.9)).toBe(1);
    expect(lastAtOrBefore(times, 99)).toBe(2);
    expect(lastAtOrBefore([], 1)).toBe(-1);
  });
});

describe('nearby', () => {
  it('snaps only within the pixel distance', () => {
    expect(nearby([10, 20], 12, 2, 5)).toBe(10);
    expect(nearby([10, 20], 17, 2, 10)).toBe(20);
    expect(nearby([10, 20], 15, 2, 5)).toBeNull();
    expect(nearby([], 15, 2, 5)).toBeNull();
  });
});

describe('nextLevel', () => {
  it('steps through the zoom stops within the bounds', () => {
    expect(nextLevel(6, true, 24)).toBe(3);
    expect(nextLevel(6, false, 24)).toBe(12);
    expect(nextLevel(24, false, 24)).toBe(24);
    expect(nextLevel(1, true, 24)).toBe(MIN_SPAN);
    expect(nextLevel(4.5, false, 100)).toBe(6);
  });
});

describe('texts', () => {
  it('names steps and spans', () => {
    expect(stepText(15)).toBe('15 min');
    expect(stepText(180)).toBe('3 h');
    expect(stepText(1440)).toBe('1 d');
    expect(spanText(1)).toBe('60 min');
    expect(spanText(6)).toBe('6 h');
    expect(spanText(72)).toBe('3 d');
  });
});
