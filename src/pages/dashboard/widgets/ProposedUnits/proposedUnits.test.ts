import { describe, expect, it } from 'vitest';
import type { ProposedUnit } from '@/api/aao';
import { distanceAccuracyHint } from './proposedUnits';

const unit = (u: Partial<ProposedUnit>): ProposedUnit => ({
  unit_id: 'u1',
  name: 'RTW 1',
  call_sign: 'RK 1',
  unit_type: { id: 't', name: 'RTW', function_code: '83' },
  status: 2,
  distance_m: 1200,
  substitute_for: null,
  level: 0,
  ...u,
});

describe('distanceAccuracyHint', () => {
  it('marks a position less accurate than the threshold', () => {
    expect(distanceAccuracyHint(unit({ accuracy_m: 450 }), 100)).toEqual({
      state: 'inaccurate',
      label: '±450 m',
      text: 'Position accurate to ±450 m, above the 100 m threshold',
    });
  });

  it('marks an unknown accuracy', () => {
    expect(distanceAccuracyHint(unit({ accuracy_m: null }), 100)?.state).toBe('unknown');
  });

  it.each([
    { name: 'accurate enough', u: unit({ accuracy_m: 20 }) },
    { name: 'no distance', u: unit({ distance_m: null, accuracy_m: null }) },
    { name: 'an API without accuracy_m', u: unit({}) },
  ])('leaves out $name', ({ u }) => {
    expect(distanceAccuracyHint(u, 100)).toBeNull();
  });
});
