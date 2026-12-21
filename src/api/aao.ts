import { request } from './client';
import type { EntityMeta } from './entity';
import { listFetcher } from './list';
import type { MissionUnit } from './missionUnits';
import { useResource } from './resource';

// The AAO (Alarm- und Ausrückeordnung): which unit types a mission type
// needs, and which types stand in for a missing one. The catalogs are
// readable by everyone and replicated (offlineStore.ts) like the mission
// catalogs; changing them needs aao.manage. A unit has the unit type whose
// function code equals its own (the "83" of "12/83-1").

export type UnitType = EntityMeta & {
  id: string;
  name: string;
  description: string;
  function_code: string;
};

export type UnitTypeRef = Pick<UnitType, 'id' | 'name' | 'function_code'>;

export type AaoRuleItem = { id: string; unit_type_id: string; count: number };

// One rule per mission type. Items are filled in their order; each unit type
// is in one item at most. max_distance_m bounds every proposed unit,
// substitutes included; null for no limit.
export type AaoRule = EntityMeta & {
  id: string;
  mission_type_id: string;
  max_distance_m: number | null;
  description: string;
  items: AaoRuleItem[];
};

// rule_id null: a global substitution, which every rule tries after its own.
// Lower priorities are tried first.
export type AaoSubstitution = EntityMeta & {
  id: string;
  rule_id: string | null;
  unit_type_id: string;
  substitute_id: string;
  priority: number;
};

// The metadata is absent while no admin saved them yet.
export type AaoSettings = Partial<EntityMeta> & {
  // The FMS statuses a unit must have to be proposed, sorted.
  proposable_statuses: number[];
};

// The FMS statuses a unit can have: 0, 5 and 9 are requests, not statuses.
export const proposableStatusChoices = [1, 2, 3, 4, 6, 7, 8] as const;

export const unitTypesPath = '/api/v1/unit-types';
export const aaoRulesPath = '/api/v1/aao-rules';
export const aaoSubstitutionsPath = '/api/v1/aao-substitutions';
export const aaoSettingsPath = '/api/v1/aao-settings';

export const fetchUnitTypes = listFetcher<UnitType>('unit_types');
export const fetchAaoRules = listFetcher<AaoRule>('aao_rules');
export const fetchAaoSubstitutions = listFetcher<AaoSubstitution>('aao_substitutions');

const entity = (path: string, id: string) => `${path}/${encodeURIComponent(id)}`;
const json = (method: string, input: unknown) => ({ method, body: JSON.stringify(input) });

export type UnitTypeInput = { name: string; description?: string; function_code: string };

export const unitTypesApi = {
  create: (input: UnitTypeInput) => request<UnitType>(unitTypesPath, json('POST', input)),
  patch: (id: string, input: Partial<UnitTypeInput>) =>
    request<UnitType>(entity(unitTypesPath, id), json('PATCH', input)),
  remove: (id: string) => request<void>(entity(unitTypesPath, id), { method: 'DELETE' }),
};

// The units of a type, as the units server lists them now; 503 without one.
export const unitTypeUnitsPath = (id: string) => `${entity(unitTypesPath, id)}/units`;

export type AaoRuleInput = {
  mission_type_id: string;
  max_distance_m: number | null;
  description?: string;
  items: { unit_type_id: string; count: number }[];
};

export const aaoRulesApi = {
  create: (input: AaoRuleInput) => request<AaoRule>(aaoRulesPath, json('POST', input)),
  // Replaces the rule with its items.
  replace: (id: string, input: AaoRuleInput) =>
    request<AaoRule>(entity(aaoRulesPath, id), json('PUT', input)),
  remove: (id: string) => request<void>(entity(aaoRulesPath, id), { method: 'DELETE' }),
};

export type AaoSubstitutionInput = {
  rule_id: string | null;
  unit_type_id: string;
  substitute_id: string;
  priority: number;
};

export const aaoSubstitutionsApi = {
  create: (input: AaoSubstitutionInput) =>
    request<AaoSubstitution>(aaoSubstitutionsPath, json('POST', input)),
  replace: (id: string, input: AaoSubstitutionInput) =>
    request<AaoSubstitution>(entity(aaoSubstitutionsPath, id), json('PUT', input)),
  remove: (id: string) => request<void>(entity(aaoSubstitutionsPath, id), { method: 'DELETE' }),
};

export function useAaoSettings() {
  const { data, error, reload } = useResource<AaoSettings>(aaoSettingsPath);
  return { settings: data, error, reload };
}

export const aaoSettingsApi = {
  replace: (proposable_statuses: number[]) =>
    request<AaoSettings>(aaoSettingsPath, json('PUT', { proposable_statuses })),
};

// The substitutions a rule uses, in the order the API tries them: its own,
// then the global ones, each by priority.
// A deleted unit type is still named by rows written before; the API refuses
// a delete while one is in use, so this is only for rows not yet reloaded.
export const unitTypeName = (byId: ReadonlyMap<string, UnitType>, id: string) =>
  byId.get(id)?.name ?? '(deleted)';

export function substitutionsOf(
  subs: readonly AaoSubstitution[],
  ruleId: string | null,
): AaoSubstitution[] {
  const own = (s: AaoSubstitution) => (s.rule_id === null ? 1 : 0);
  return subs
    .filter((s) => s.rule_id === null || s.rule_id === ruleId)
    .toSorted((a, b) => own(a) - own(b) || a.priority - b.priority);
}

// The proposal

// Why a mission gets no items: not_dispatchable (not open or in progress),
// no_rule (its type has none, or it has no type), no_location (no
// coordinates), units_unavailable (the API has no units server, or it is
// down).
export type AaoProposalStatus =
  'ok' | 'not_dispatchable' | 'no_rule' | 'no_location' | 'units_unavailable';

export type ProposedUnit = {
  unit_id: string;
  name: string;
  call_sign: string;
  unit_type: UnitTypeRef;
  // The FMS status; null when unknown.
  status: number | null;
  // null when the unit's position is unknown.
  distance_m: number | null;
  // The radius in metres the unit's position is accurate to; null when
  // unknown. Absent from an API older than TMD-API #63.
  accuracy_m?: number | null;
  // The required unit type the unit stands in for; null when it is of it.
  substitute_for: string | null;
  // 0 for the required type, 1 for its substitutes, 2 for theirs …
  level: number;
};

export type AaoProposalItem = {
  item_id: string;
  unit_type: UnitTypeRef;
  required: number;
  // Active assignments of the mission that count for the item.
  assigned: number;
  // What neither the assignments nor the proposal fill.
  missing: number;
  proposed: ProposedUnit[];
  substitutes: ProposedUnit[];
  // Further candidates, to load with fetchAaoCandidates.
  more_available: number;
};

export type AaoProposal = {
  status: AaoProposalStatus;
  rule_id: string | null;
  // Empty unless status is ok.
  items: AaoProposalItem[];
};

export type AaoCandidates = {
  status: AaoProposalStatus;
  units: ProposedUnit[];
  more_available: number;
};

export const aaoProposalPath = (missionId: string) =>
  `/api/v1/missions/${encodeURIComponent(missionId)}/aao-proposal`;

// The proposal depends on the units' statuses and positions, which change
// all the time, so it is neither persisted nor replicated.
export const fetchAaoProposal = (missionId: string, signal?: AbortSignal) =>
  request<AaoProposal>(aaoProposalPath(missionId), { signal });

export const candidatesPage = 20;

export function fetchAaoCandidates(
  missionId: string,
  itemId: string,
  offset: number,
  limit = candidatesPage,
): Promise<AaoCandidates> {
  const q = new URLSearchParams({ item: itemId, offset: String(offset), limit: String(limit) });
  return request<AaoCandidates>(`${aaoProposalPath(missionId)}/candidates?${q}`);
}

export type AaoAssignOutcome =
  'assigned' | 'assigned_alarm_failed' | 'assigned_alarm_not_permitted' | 'failed';

export type AaoAssignResult = {
  unit_id: string;
  outcome: AaoAssignOutcome;
  mission_unit: MissionUnit | null;
  // Why the assignment or the alarm failed.
  error: string | null;
};

export type AaoAssignment = { unit_id: string; substitute_for: string | null };

// Assigns the units one by one, each with its own result; alarm also sets
// them to the alarm status, which needs units.alarm.
export const aaoAssign = (missionId: string, units: AaoAssignment[], alarm: boolean) =>
  request<{ results: AaoAssignResult[] }>(
    `/api/v1/missions/${encodeURIComponent(missionId)}/aao-assign`,
    json('POST', { units, alarm }),
  ).then((r) => r.results);

export const assignedOutcome = (o: AaoAssignOutcome) => o !== 'failed';
