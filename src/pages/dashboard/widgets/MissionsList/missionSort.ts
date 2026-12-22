import type { Mission } from '@/api/missions';

export const missionSorts = [
  { value: 'created', label: 'Created (newest first)' },
  { value: 'updated', label: 'Last change (latest first)' },
  { value: 'type', label: 'Type (A–Z)' },
] as const;

export type MissionSort = (typeof missionSorts)[number]['value'];

// missions come newest first (useMissions) and sorting is stable, so 'created'
// keeps them as they are and equal keys stay newest first. Missions without a
// type, or with one not (yet) in the catalog, come last.
export function sortMissions(
  missions: readonly Mission[],
  sort: MissionSort,
  types: ReadonlyMap<string, { name: string }>,
): readonly Mission[] {
  switch (sort) {
    case 'created':
      return missions;
    case 'updated':
      return missions.toSorted((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
    case 'type': {
      const nameOf = (m: Mission) =>
        m.mission_type === null ? undefined : types.get(m.mission_type)?.name;
      return missions.toSorted((a, b) => {
        const x = nameOf(a);
        const y = nameOf(b);
        if (x === undefined || y === undefined) {
          return Number(x === undefined) - Number(y === undefined);
        }
        return x.localeCompare(y, undefined, { sensitivity: 'base' });
      });
    }
  }
}
