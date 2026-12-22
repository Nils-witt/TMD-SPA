import { request } from './client';
import type { EntityMeta } from './entity';
import type { MissionFields } from './missions';
import { useResource } from './resource';

// The mission fields admins can require when a mission is created, in the
// form's order. The occurred event is always required, so it is not listed.
export const requirableMissionFields = [
  { key: 'mission_type', label: 'Type', group: 'Description' },
  { key: 'callee', label: 'Callee', group: 'Description' },
  { key: 'callee_phone', label: 'Callee phone', group: 'Description' },
  { key: 'address_object_name', label: 'Object', group: 'Address' },
  { key: 'address_street', label: 'Street', group: 'Address' },
  { key: 'address_house_number', label: 'No.', group: 'Address' },
  { key: 'address_city', label: 'City', group: 'Address' },
  { key: 'address_district', label: 'District', group: 'Address' },
  { key: 'address_coordinates', label: 'Coordinates', group: 'Address' },
  { key: 'destination_object_name', label: 'Object', group: 'Destination' },
  { key: 'destination_street', label: 'Street', group: 'Destination' },
  { key: 'destination_house_number', label: 'No.', group: 'Destination' },
  { key: 'destination_city', label: 'City', group: 'Destination' },
  { key: 'destination_district', label: 'District', group: 'Destination' },
  { key: 'destination_coordinates', label: 'Coordinates', group: 'Destination' },
] as const satisfies readonly { key: keyof MissionFields; label: string; group: string }[];

export type RequirableMissionField = (typeof requirableMissionFields)[number]['key'];

// Readable by everyone, replaced by the admin group only. The metadata is
// absent before the first change.
export type MissionSettings = { required_fields: RequirableMissionField[] } & Partial<EntityMeta>;

export const missionSettingsPath = '/api/v1/mission-settings';

export const useMissionSettings = () => useResource<MissionSettings>(missionSettingsPath);

const none: readonly RequirableMissionField[] = [];

// Empty while loading and with an API older than the settings (404); the API
// checks a new mission itself.
export const useRequiredMissionFields = () => useMissionSettings().data?.required_fields ?? none;

export const missionSettingsApi = {
  replace: (required_fields: readonly RequirableMissionField[]) =>
    request<MissionSettings>(missionSettingsPath, {
      method: 'PUT',
      body: JSON.stringify({ required_fields }),
    }),
};

const filled = (v: unknown) => (typeof v === 'string' ? v.trim() !== '' : v != null);

// The required fields a new mission lacks, as the API judges them. A field
// this version does not know is left to the API.
export function missingMissionFields(
  mission: MissionFields,
  required: readonly RequirableMissionField[],
): RequirableMissionField[] {
  return requirableMissionFields
    .filter(({ key }) => required.includes(key) && !filled(mission[key]))
    .map(({ key }) => key);
}

// "Type, Address: City": the address and its destination share their labels,
// so theirs name the section.
export function missionFieldNames(keys: readonly RequirableMissionField[]): string {
  return requirableMissionFields
    .filter(({ key }) => keys.includes(key))
    .map(({ label, group }) => (group === 'Description' ? label : `${group}: ${label}`))
    .join(', ');
}
