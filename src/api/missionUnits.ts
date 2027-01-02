import { useMemo } from 'react';
import { request } from './client';
import type { EntityMeta, Timestamp } from './entity';
import { listFetcher } from './list';
import { useResource } from './resource';

// A unit of the units server (units.ts) assigned to a mission. A unit is on
// at most one mission at a time: the API answers 409 while it is on one,
// this or another. Releasing keeps the assignment as history; closing a
// mission releases its units.
export type MissionUnit = EntityMeta & {
  id: string;
  mission: string;
  unit_id: string;
  // As the unit was named when assigned, for when the units server no longer
  // knows it.
  unit_name: string;
  unit_call_sign: string;
  unit_function: string;
  released_at: Timestamp | null;
  // Empty while assigned.
  released_by: string;
  // Assigned from the AAO's proposal; aao_substitutes is the unit type it
  // stands in for, null when it is of the required type or not from the AAO.
  // Absent from an older API's (or a stored older) answer.
  aao_assigned?: boolean;
  aao_substitutes?: string | null;
};

export const missionUnitsPath = '/api/v1/mission-units';

// What an update can say changed.
export const missionNoticeFields = [
  { value: 'type', label: 'Type' },
  { value: 'address', label: 'Address' },
  { value: 'position', label: 'Position' },
  { value: 'details', label: 'Details' },
] as const;

export type MissionNoticeField = (typeof missionNoticeFields)[number]['value'];

// News of its mission for an assigned unit. An update carries the mission as
// the API has it, so only what changed is named.
export type MissionNotice =
  | { kind: 'mission_update'; changed: MissionNoticeField[] }
  | { kind: 'mission_abort'; reason?: string };

export const missionNoticeKinds: readonly { value: MissionNotice['kind']; label: string }[] = [
  { value: 'mission_update', label: 'Update' },
  { value: 'mission_abort', label: 'Abort' },
];

// Every current assignment, of all missions: which mission a unit is on.
export const activeMissionUnitsPath = `${missionUnitsPath}?active=true`;

export const fetchMissionUnits = listFetcher<MissionUnit>('mission_units');

export const missionUnitsApi = {
  assign: (missionId: string, unitId: string) =>
    request<MissionUnit>(missionUnitsPath, {
      method: 'POST',
      body: JSON.stringify({ mission: missionId, unit_id: unitId }),
    }),
  release: (id: string) =>
    request<MissionUnit>(`${missionUnitsPath}/${encodeURIComponent(id)}/release`, {
      method: 'POST',
    }),
  // Sends the unit the mission's alarm again (units.alarm); 204, no body.
  alarm: (id: string) =>
    request<void>(`${missionUnitsPath}/${encodeURIComponent(id)}/alarm`, {
      method: 'POST',
    }),
  // Tells the unit its mission changed or is aborted (units.alarm); 204, no
  // body. The assignment stays as it is.
  notify: (id: string, notice: MissionNotice) =>
    request<void>(`${missionUnitsPath}/${encodeURIComponent(id)}/notify`, {
      method: 'POST',
      body: JSON.stringify(notice),
    }),
};

export const isAssigned = (u: MissionUnit) => u.released_at === null;

export const missionUnitLabel = (
  u: Pick<MissionUnit, 'unit_id' | 'unit_name' | 'unit_call_sign'>,
) => u.unit_call_sign || u.unit_name || u.unit_id;

// The current assignment of each unit, by unit ID.
export function useActiveMissionUnits() {
  const res = useResource<MissionUnit[]>(activeMissionUnitsPath, fetchMissionUnits);
  const byUnit = useMemo(() => new Map((res.data ?? []).map((u) => [u.unit_id, u])), [res.data]);
  return { ...res, byUnit };
}
