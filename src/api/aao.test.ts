import { describe, expect, it } from 'vitest';
import { type AaoSubstitution, aaoProposalPath, assignedOutcome, substitutionsOf } from './aao';

const sub = (id: string, rule_id: string | null, priority: number): AaoSubstitution => ({
  id,
  rule_id,
  unit_type_id: 'rtw',
  substitute_id: 'ktw',
  priority,
  created_at: '',
  created_by: '',
  updated_by: '',
  updated_at: '',
});

describe('substitutionsOf', () => {
  const subs = [
    sub('global-1', null, 1),
    sub('other', 'r2', 0),
    sub('own-5', 'r1', 5),
    sub('global-0', null, 0),
    sub('own-2', 'r1', 2),
  ];

  it('puts the rule’s own first, then the global ones, each by priority', () => {
    expect(substitutionsOf(subs, 'r1').map((s) => s.id)).toEqual([
      'own-2',
      'own-5',
      'global-0',
      'global-1',
    ]);
  });

  it('gives only the global ones without a rule', () => {
    expect(substitutionsOf(subs, null).map((s) => s.id)).toEqual(['global-0', 'global-1']);
  });
});

it('aaoProposalPath escapes the mission ID', () => {
  expect(aaoProposalPath('a/b')).toBe('/api/v1/missions/a%2Fb/aao-proposal');
});

it('assignedOutcome counts every outcome but failed as assigned', () => {
  expect(assignedOutcome('assigned_alarm_failed')).toBe(true);
  expect(assignedOutcome('failed')).toBe(false);
});
