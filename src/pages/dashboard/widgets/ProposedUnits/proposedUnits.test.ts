import { describe, expect, it } from 'vitest';
import type { AaoProposalItem, ProposedUnit } from '@/api/aao';
import type { MissionUnit } from '@/api/missionUnits';
import { assignedByType, proposalSlots, distanceAccuracyHint, stillNeeded } from './proposedUnits';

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

describe('stillNeeded', () => {
  const item = (required: number, assigned: number, missing: number): AaoProposalItem => ({
    item_id: 'i1',
    unit_type: { id: 't', name: 'EVT', function_code: '84' },
    required,
    assigned,
    missing,
    proposed: [],
    substitutes: [],
    more_available: 0,
  });

  it('counts what the assignments leave, whatever the proposal fills', () => {
    // Two needed, one proposed: the API's missing is 1 already.
    expect(stillNeeded(item(2, 0, 1))).toBe(2);
  });

  it('is never negative', () => {
    expect(stillNeeded(item(1, 2, 0))).toBe(0);
  });
});

describe('assignedByType', () => {
  const types = [
    { id: 'rtw', name: 'RTW', function_code: '83' },
    { id: 'evt', name: 'EVT', function_code: '84' },
  ];
  const mu = (id: string, fn: string, extra: Partial<MissionUnit> = {}) =>
    ({
      id,
      mission: 'm1',
      unit_id: id,
      unit_name: id,
      unit_call_sign: '',
      unit_function: fn,
      released_at: null,
      released_by: '',
      ...extra,
    }) as MissionUnit;

  it('counts by function code, a substitute for the type it stands in for', () => {
    const got = assignedByType(
      [mu('a', '83'), mu('b', '84', { aao_substitutes: 'rtw' }), mu('c', '84'), mu('d', '99')],
      types,
    );
    expect(got.get('rtw')?.map((a) => a.unit_id)).toEqual(['a', 'b']);
    expect(got.get('evt')?.map((a) => a.unit_id)).toEqual(['c']);
    expect(got.size).toBe(2);
  });

  it('leaves out released units', () => {
    expect(
      assignedByType([mu('a', '83', { released_at: '2026-12-21T10:00:00Z' })], types).size,
    ).toBe(0);
  });
});

describe('proposalSlots', () => {
  const unit = (id: string) => ({ unit_id: id }) as ProposedUnit;
  const item = { proposed: [unit('a')], substitutes: [unit('b')], missing: 1 };

  it('puts the picks in, a missing row filled by one', () => {
    const picks = new Map([
      ['unit:a', unit('x')],
      ['missing:0', unit('y')],
    ]);
    expect(
      proposalSlots(item, picks, new Set()).map((s) => [s.key, s.unit?.unit_id, s.replaced]),
    ).toEqual([
      ['unit:a', 'x', true],
      ['unit:b', 'b', false],
      ['missing:0', 'y', true],
    ]);
  });

  it('leaves out units on the mission and keeps the unfilled rows', () => {
    expect(
      proposalSlots(item, undefined, new Set(['a'])).map((s) => [s.key, s.unit?.unit_id ?? null]),
    ).toEqual([
      ['unit:b', 'b'],
      ['missing:0', null],
    ]);
  });
});
