import { describe, expect, it } from 'vitest';
import type { Mission } from '@/api/missions';
import { type MissionSort, sortMissions } from './missionSort';

const mission = (id: string, mission_type: string | null, updated_at: string) =>
  ({ id, mission_type, updated_at }) as Mission;

// Newest first, as useMissions gives them.
const missions = [
  mission('5', null, '2026-01-05T10:00:00.000Z'),
  mission('4', 'fire', '2026-01-04T10:00:00.000Z'),
  mission('3', 'gone', '2026-01-09T10:00:00.000Z'),
  mission('2', 'accident', '2026-01-08T10:00:00.000Z'),
  mission('1', 'fire', '2026-01-04T10:00:00.000Z'),
];
const types = new Map([
  ['fire', { name: 'Fire' }],
  ['accident', { name: 'accident' }],
]);
const ids = (sort: MissionSort) => sortMissions(missions, sort, types).map((m) => m.id);

describe('sortMissions', () => {
  it('keeps the newest first by creation', () => {
    expect(ids('created')).toEqual(['5', '4', '3', '2', '1']);
  });

  it('puts the latest change first, equal ones newest first', () => {
    expect(ids('updated')).toEqual(['3', '2', '5', '4', '1']);
  });

  it('sorts by type name ignoring case, unknown and missing types last', () => {
    expect(ids('type')).toEqual(['2', '4', '1', '5', '3']);
  });
});
