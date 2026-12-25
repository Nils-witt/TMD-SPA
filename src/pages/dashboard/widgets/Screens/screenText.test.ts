import { describe, expect, it } from 'vitest';
import type { Screen } from '@/api/screens';
import { durationText, endProblem, fromLocalInput, sortScreens, toLocalInput } from './screenText';

describe('the end of a link', () => {
  it('goes through the input and back', () => {
    const d = new Date(2026, 0, 5, 7, 9);
    expect(toLocalInput(d)).toBe('2026-01-05T07:09');
    expect(fromLocalInput('2026-01-05T07:09')).toEqual(d);
    expect(fromLocalInput('')).toBeNull();
  });

  it('is in the future and within the limit', () => {
    const now = Date.now();
    const at = (ms: number) => new Date(now + ms);
    expect(endProblem(null, 3600, now)).toMatch(/Enter/);
    expect(endProblem(at(-1), 3600, now)).toMatch(/future/);
    expect(endProblem(at(3_600_000), 3600, now)).toBeNull();
    expect(endProblem(at(3_700_000), 3600, now)).toBe('A link lasts 1 hour at most.');
  });

  it('names the limit', () => {
    expect(durationText(720 * 3600)).toBe('30 days');
    expect(durationText(12 * 3600)).toBe('12 hours');
    expect(durationText(1800)).toBe('30 minutes');
  });
});

it('lists the waiting screens first', () => {
  const s = (name: string, linked: boolean) =>
    ({ name, link: linked ? {} : null }) as unknown as Screen;
  const sorted = sortScreens([s('C', true), s('B', false), s('A', true), s('D', false)]);
  expect(sorted.map((x) => x.name)).toEqual(['B', 'D', 'A', 'C']);
});
