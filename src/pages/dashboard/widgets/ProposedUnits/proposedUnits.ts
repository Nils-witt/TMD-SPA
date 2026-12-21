import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type AaoAssignOutcome,
  type AaoProposal,
  type AaoProposalItem,
  type AaoProposalStatus,
  aaoAssign,
  aaoProposalPath,
  assignedOutcome,
  fetchAaoCandidates,
  type ProposedUnit,
  type UnitTypeRef,
} from '@/api/aao';
import { useOffline } from '@/api/connectivity';
import { type MissionUnit, useActiveMissionUnits } from '@/api/missionUnits';
import { useReplica } from '@/api/replica';
import { useResource } from '@/api/resource';
import { useUnits } from '@/api/units';
import { useHasPermission } from '@/app/session';
import { useCatalogs } from '@/data/catalogContext';
import type { MissionData } from '@/data/missionData';
import {
  accuracyText,
  formatAccuracy,
  type PositionAccuracy,
  positionAccuracy,
} from '../shared/accuracy';

// The state of the Proposed Units widget, shared by the desktop widget and
// its MUI variant on /m.

export const proposalHints: Record<Exclude<AaoProposalStatus, 'ok'>, string> = {
  not_dispatchable: 'Units are proposed for open and in-progress missions only.',
  no_rule: 'The mission’s type has no AAO rule, or the mission has no type.',
  no_location: 'The mission has no coordinates: set its position to get a proposal.',
  units_unavailable: 'The units server is not available, so no units can be proposed.',
};

export const unitText = (u: ProposedUnit) => u.call_sign || u.name;

export const distanceUnknown = 'unknown';

export type DistanceAccuracyHint = {
  state: Exclude<PositionAccuracy, 'ok'>;
  // ±450 m, or ±? when unknown.
  label: string;
  // For the tooltip and accessible name.
  text: string;
};

// Marks a unit's distance as unreliable: its position is less accurate than
// the threshold, or its accuracy unknown. None without a distance, and none
// while the API sends no accuracy_m at all, which would mark every unit.
export function distanceAccuracyHint(
  u: ProposedUnit,
  thresholdM: number,
): DistanceAccuracyHint | null {
  if (u.distance_m === null || u.accuracy_m === undefined) return null;
  const state = positionAccuracy(u.accuracy_m, thresholdM);
  if (state === 'ok') return null;
  return {
    state,
    label: u.accuracy_m === null ? '±?' : formatAccuracy(u.accuracy_m),
    text: accuracyText(u.accuracy_m, thresholdM),
  };
}

// How many units of the item the mission still needs beyond its assignments,
// which the proposal tries to fill. The API's missing is what is left after
// the proposal too.
export const stillNeeded = (item: AaoProposalItem) => Math.max(item.required - item.assigned, 0);

// Units move and change status all the time; a burst of changes reloads the
// proposal once.
const unitsDebounceMs = 2000;

export type AssignResult = {
  unitId: string;
  label: string;
  outcome: AaoAssignOutcome;
  error: string | null;
};

export function outcomeText(r: AssignResult, alarmed: boolean): string {
  switch (r.outcome) {
    case 'assigned':
      return alarmed ? 'Assigned and alarmed' : 'Assigned';
    case 'assigned_alarm_failed':
      return `Assigned, alarm failed${r.error ? `: ${r.error}` : ''}`;
    case 'assigned_alarm_not_permitted':
      return 'Assigned, not alarmed (needs units.alarm)';
    case 'failed':
      return `Not assigned${r.error ? `: ${r.error}` : ''}`;
  }
}

type More = { units: ProposedUnit[]; remaining: number; loading: boolean };

// A unit on the mission that counts for an item.
export type AssignedUnit = {
  unit_id: string;
  // Call sign, else name, as assigned when the units server no longer knows it.
  label: string;
  name: string;
  status: number | null;
  // Its own type; null when its function code names none.
  unitType: UnitTypeRef | null;
  // The item's type it was assigned as a substitute for.
  substituteFor: string | null;
};

// The mission's current assignments per unit type ID, counted as the API
// counts them for the proposal: one the AAO assigned as a substitute for the
// type it stood in for, any other for the type of the function code saved at
// its assignment, none without such a type.
export function assignedByType(
  assignments: readonly MissionUnit[],
  unitTypes: readonly UnitTypeRef[],
): Map<string, MissionUnit[]> {
  const byCode = new Map(unitTypes.filter((t) => t.function_code).map((t) => [t.function_code, t]));
  const out = new Map<string, MissionUnit[]>();
  for (const a of assignments) {
    if (a.released_at !== null) continue;
    const typeId = a.aao_substitutes || byCode.get(a.unit_function)?.id;
    if (!typeId) continue;
    out.set(typeId, [...(out.get(typeId) ?? []), a]);
  }
  return out;
}

// A row of an item that a unit may fill: a proposed unit or substitute
// (unit:<its ID>) or a unit none fills (missing:<n>). unit is the one picked
// as its replacement, else the proposal's; null for a missing one unpicked.
export type ProposalSlot = {
  key: string;
  unit: ProposedUnit | null;
  replaced: boolean;
};

// The slots of an item in the proposal's order, with the picked replacements
// put in and those of units already on the mission left out.
export function proposalSlots(
  item: Pick<AaoProposalItem, 'proposed' | 'substitutes' | 'missing'>,
  picks: ReadonlyMap<string, ProposedUnit> | undefined,
  taken: ReadonlySet<string>,
): ProposalSlot[] {
  const slot = (key: string, unit: ProposedUnit | null): ProposalSlot => {
    const pick = picks?.get(key);
    return { key, unit: pick ?? unit, replaced: pick !== undefined };
  };
  return [
    ...[...item.proposed, ...item.substitutes].map((u) => slot(`unit:${u.unit_id}`, u)),
    ...Array.from({ length: item.missing }, (_, n) => slot(`missing:${n}`, null)),
  ].filter((s) => s.unit === null || !taken.has(s.unit.unit_id));
}

export type ProposalItemView = AaoProposalItem & {
  // The rows units fill, replacements put in; what Assign All assigns.
  slots: ProposalSlot[];
  // The units on the mission that count for it, before the proposed ones.
  assignedUnits: AssignedUnit[];
  // Candidates loaded with "more", after the proposed ones.
  extra: ProposedUnit[];
  // How many "more" can still load.
  remaining: number;
  loadingMore: boolean;
};

export function useProposedUnits({ mission, readOnly }: MissionData) {
  const offline = useOffline();
  const canAlarm = useHasPermission('units.alarm');
  const replica = useReplica();
  const active = useActiveMissionUnits();
  const missionId = mission?.id ?? null;
  // Online only: it depends on the live unit feed (persist: false).
  const path = missionId !== null && !offline ? aaoProposalPath(missionId) : null;
  const proposal = useResource<AaoProposal>(path, undefined, { persist: false });
  const { reload } = proposal;

  const units = useUnits();
  const seenUnits = useRef(units.data);
  useEffect(() => {
    const before = seenUnits.current;
    seenUnits.current = units.data;
    // The first list is no change; the proposal loads on its own.
    if (path === null || before === undefined || units.data === before) return;
    const t = setTimeout(() => void reload(), unitsDebounceMs);
    return () => clearTimeout(t);
  }, [units.data, path, reload]);

  // Loaded candidates belong to the proposal they extend.
  const [more, setMore] = useState<{ of: AaoProposal | undefined; byItem: Map<string, More> }>({
    of: proposal.data,
    byItem: new Map(),
  });
  if (more.of !== proposal.data) setMore({ of: proposal.data, byItem: new Map() });

  // The replacements picked per item and slot, as long as the proposal holds.
  const [picks, setPicks] = useState<{
    of: AaoProposal | undefined;
    byItem: Map<string, Map<string, ProposedUnit>>;
  }>({ of: proposal.data, byItem: new Map() });
  if (picks.of !== proposal.data) setPicks({ of: proposal.data, byItem: new Map() });

  const [alarm, setAlarm] = useState(true);
  const [assigning, setAssigning] = useState<ReadonlySet<string>>(new Set());
  const [results, setResults] = useState<{ alarmed: boolean; list: AssignResult[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const { unitTypes } = useCatalogs();
  const onMission = useMemo(
    () =>
      assignedByType(
        (active.data ?? []).filter((a) => a.mission === missionId),
        unitTypes.items,
      ),
    [active.data, missionId, unitTypes.items],
  );
  const unitsById = useMemo(
    () => new Map((units.data?.units ?? []).map((u) => [u.id, u])),
    [units.data],
  );
  const byCode = useMemo(
    () => new Map(unitTypes.items.filter((t) => t.function_code).map((t) => [t.function_code, t])),
    [unitTypes.items],
  );

  const items: ProposalItemView[] = (proposal.data?.items ?? []).map((it) => {
    const m = more.byItem.get(it.item_id);
    const assignedUnits = (onMission.get(it.unit_type.id) ?? []).map((a): AssignedUnit => {
      const u = unitsById.get(a.unit_id);
      return {
        unit_id: a.unit_id,
        label: (u ? u.call_sign || u.name : a.unit_call_sign || a.unit_name) || a.unit_id,
        name: u?.name ?? a.unit_name,
        status: u?.status?.code ?? null,
        unitType: byCode.get(a.unit_function) ?? null,
        substituteFor: a.aao_substitutes || null,
      };
    });
    // Until the proposal reloads, a unit just assigned is in both.
    const taken = new Set(assignedUnits.map((a) => a.unit_id));
    const notTaken = (list: ProposedUnit[]) => list.filter((u) => !taken.has(u.unit_id));
    return {
      ...it,
      slots: proposalSlots(it, picks.byItem.get(it.item_id), taken),
      proposed: notTaken(it.proposed),
      substitutes: notTaken(it.substitutes),
      assignedUnits,
      // As loaded: its length is the next page's offset.
      extra: m?.units ?? [],
      remaining: m ? m.remaining : it.more_available,
      loadingMore: m?.loading ?? false,
    };
  });

  const loadMore = useCallback(
    (item: ProposalItemView) => {
      if (missionId === null || item.loadingMore || item.remaining === 0) return;
      const of = proposal.data;
      const update = (m: More) =>
        setMore((prev) =>
          prev.of === of ? { of, byItem: new Map(prev.byItem).set(item.item_id, m) } : prev,
        );
      update({ units: item.extra, remaining: item.remaining, loading: true });
      fetchAaoCandidates(missionId, item.item_id, item.extra.length)
        .then((page) =>
          update({
            units: [...item.extra, ...page.units],
            remaining: page.more_available,
            loading: false,
          }),
        )
        .catch((err: unknown) => {
          update({ units: item.extra, remaining: item.remaining, loading: false });
          setError((err as Error).message);
        });
    },
    [missionId, proposal.data],
  );

  // unit null undoes the slot's replacement.
  const replace = useCallback(
    (itemId: string, slot: string, unit: ProposedUnit | null) =>
      setPicks((prev) => {
        const slots = new Map(prev.byItem.get(itemId));
        if (unit === null) slots.delete(slot);
        else slots.set(slot, unit);
        return { of: prev.of, byItem: new Map(prev.byItem).set(itemId, slots) };
      }),
    [],
  );

  const canAssign = !readOnly && !offline && proposal.data?.status === 'ok';
  const alarmed = alarm && canAlarm;

  const assign = useCallback(
    async (list: ProposedUnit[]) => {
      if (missionId === null || list.length === 0) return;
      const ids = new Set(list.map((u) => u.unit_id));
      setAssigning(ids);
      setError(null);
      const labels = new Map(list.map((u) => [u.unit_id, unitText(u)]));
      try {
        const answers = await aaoAssign(
          missionId,
          list.map((u) => ({ unit_id: u.unit_id, substitute_for: u.substitute_for })),
          alarmed,
        );
        for (const a of answers) if (a.mission_unit) replica.put('mission_units', a.mission_unit);
        // Only what went wrong: an assigned unit shows as such in its row.
        const problems = answers
          .filter((a) => a.outcome !== 'assigned')
          .map((a) => ({
            unitId: a.unit_id,
            label: labels.get(a.unit_id) ?? a.unit_id,
            outcome: a.outcome,
            error: a.error,
          }));
        setResults(problems.length > 0 ? { alarmed, list: problems } : null);
        if (answers.some((a) => assignedOutcome(a.outcome))) void active.reload();
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setAssigning(new Set());
        // Assigned units leave the proposal; a unit taken meanwhile is
        // replaced by the next candidate.
        void reload();
      }
    },
    [missionId, alarmed, replica, active, reload],
  );

  // Every unit the proposal names, substitutes and replacements included, in
  // item order.
  const proposed = items.flatMap((it) =>
    it.slots.flatMap((s) => (s.unit === null ? [] : [s.unit])),
  );

  return {
    mission,
    offline,
    loading: path !== null && proposal.data === undefined && proposal.error === null,
    status: proposal.data?.status,
    items,
    proposed,
    reload,
    loadMore,
    replace,
    canAssign,
    canAlarm,
    alarm,
    setAlarm,
    assigning,
    assign,
    assignAll: () => assign(proposed),
    results,
    clearResults: () => setResults(null),
    error: error ?? proposal.error,
    clearError: () => setError(null),
  };
}

export type ProposedUnitsState = ReturnType<typeof useProposedUnits>;
