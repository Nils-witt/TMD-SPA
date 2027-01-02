import { ApiError, request } from './client';
import type { EntityMeta } from './entity';
import type { Coordinates, MissionStatus } from './missions';
import { requestAll } from './list';
import { type Patient, patientPath, transportUnitIn, transportUnitLabel } from './patients';
import { useResource } from './resource';
import { unitLabel } from './units';

// Transport requests: an UHS function asks for a patient in its UHS to be
// transported. The API creates an open mission of a mission type offered for
// it (transport_request), at the UHS's address, linked to the patient, and
// logs the request. The UHS needs no mission permissions: it sees the mission
// through the patient (only while the patient is in its UHS, so online only
// like the patients) and fills in its destination.

// The part of the mission the UHS sees, with the mission's field names.
export type TransportMission = EntityMeta & {
  id: string;
  occurred_event: string;
  status: MissionStatus;
  mission_type: string | null;
  mission_type_group: string | null;
  address_street: string;
  address_house_number: string;
  address_city: string;
  address_district: string;
  address_object_name: string;
  address_coordinates: Coordinates | null;
  destination_street: string;
  destination_house_number: string;
  destination_city: string;
  destination_district: string;
  destination_object_name: string;
  destination_coordinates: Coordinates | null;
};

export type TransportRequest = EntityMeta & {
  id: string;
  patient: string;
  uhs: string;
  uhs_name: string;
  mission: TransportMission;
  // The units on the mission now, as first assigned. Absent from an API older
  // than units in transport requests.
  units?: TransportUnit[];
};

// As a MissionUnit's fields: the unit as it was named when assigned.
export type TransportUnit = { unit_id: string; unit_name: string; unit_call_sign: string };

export type TransportDestination = Partial<
  Pick<
    TransportMission,
    | 'destination_street'
    | 'destination_house_number'
    | 'destination_city'
    | 'destination_district'
    | 'destination_object_name'
    | 'destination_coordinates'
  >
>;

// Below the patient's path, so the patient events (missions, patients,
// transport_requests) reload it.
export const patientTransportPath = (patientId: string) => `${patientPath(patientId)}/transport`;

export const patientTransportsPath = (patientId: string) => `${patientPath(patientId)}/transports`;

// Open until its mission is done or closed; a patient has at most one open.
export const isTransportOpen = (r: TransportRequest) =>
  r.mission.status !== 'done' && r.mission.status !== 'closed';

// The units on a request's mission now; empty for an older API.
export const transportUnitNames = (r: TransportRequest): string[] =>
  (r.units ?? []).map((u) => unitLabel({ call_sign: u.unit_call_sign, name: u.unit_name }));

// The units of a request on one line, e.g. "Units: Rotkreuz 83-1, RTW 2". A
// finished transport has released its units, so none is told only while open;
// empty then, and for an older API, which does not tell them.
export function transportUnitsLine(r: TransportRequest): string {
  if (!r.units) return '';
  if (r.units.length === 0) return isTransportOpen(r) ? 'No unit assigned yet' : '';
  const names = transportUnitNames(r);
  return `${names.length === 1 ? 'Unit' : 'Units'}: ${names.join(', ')}`;
}

// null without a request (404), so "none yet" is no error.
async function fetchTransport(path: string): Promise<TransportRequest | null> {
  try {
    return await request<TransportRequest>(path);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

// The patient's newest request (an UHS session: of its UHS); null loads
// nothing.
export const usePatientTransport = (patientId: string | null) =>
  useResource<TransportRequest | null>(
    patientId && patientTransportPath(patientId),
    fetchTransport,
    {
      persist: false,
    },
  );

// An API older than the list answers 404: its newest request is all it tells.
async function fetchTransports(path: string): Promise<TransportRequest[]> {
  try {
    return await requestAll<TransportRequest>(path, 'transports');
  } catch (err) {
    if (!(err instanceof ApiError && err.status === 404)) throw err;
    const latest = await fetchTransport(path.replace(/s$/, ''));
    return latest ? [latest] : [];
  }
}

// All of the patient's requests, newest first (an UHS session: of its UHS);
// null loads nothing.
export const usePatientTransports = (patientId: string | null) =>
  useResource<TransportRequest[]>(patientId && patientTransportsPath(patientId), fetchTransports, {
    persist: false,
  });

export type InboundMission = { id: string; name: string; unit: string };

// The missions of a patient an UHS session did not request, oldest link
// first: they brought the patient here. The session knows them by name only,
// with the unit that transported the patient (empty without one).
export function inboundMissions(
  p: Pick<Patient, 'other_missions' | 'transport_units'>,
  requests: readonly TransportRequest[],
): InboundMission[] {
  const requested = new Set(requests.map((r) => r.mission.id));
  return (p.other_missions ?? [])
    .filter((m) => !requested.has(m.id))
    .map((m) => {
      const unit = transportUnitIn(p, m.id);
      return { ...m, unit: unit ? transportUnitLabel(unit) : '' };
    });
}

export const transportsApi = {
  // 409 while the patient is inbound or has an open request; 422 for a type
  // not offered for it.
  request: (patientId: string, missionType: string) =>
    request<TransportRequest>(patientTransportPath(patientId), {
      method: 'POST',
      body: JSON.stringify({ mission_type: missionType }),
    }),
  // Fails with 412 if the mission changed since r was loaded.
  patchDestination: (r: TransportRequest, fields: TransportDestination) =>
    request<TransportRequest>(`/api/v1/missions/${encodeURIComponent(r.mission.id)}/destination`, {
      method: 'PATCH',
      headers: { 'If-Match': `"${r.mission.updated_at}"` },
      body: JSON.stringify(fields),
    }),
};

// Why the patient's transport cannot be requested now, null if it can: only
// an arrived patient, without an open request.
export function transportBlocker(
  // An older API's stay (without arrived_at) counts as arrived.
  patient: { uhs?: { arrived_at?: string | null } | null },
  latest: TransportRequest | null | undefined,
  { canEdit, readOnly }: { canEdit: boolean; readOnly: boolean },
): string | null {
  if (readOnly) return 'Not available offline or at a local cache.';
  if (!canEdit) return 'Needs the permission patients.edit.';
  if (!patient.uhs) return 'The patient is in no UHS.';
  if (patient.uhs.arrived_at === null) return 'Request a transport after the patient has arrived.';
  if (latest === undefined) return 'Loading…';
  if (latest && isTransportOpen(latest)) return 'A transport is already requested.';
  return null;
}
