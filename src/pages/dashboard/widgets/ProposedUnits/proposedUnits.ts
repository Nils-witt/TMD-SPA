import { useCallback, useEffect, useRef, useState } from 'react';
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
} from '@/api/aao';
import { useOffline } from '@/api/connectivity';
import { useActiveMissionUnits } from '@/api/missionUnits';
import { useReplica } from '@/api/replica';
import { useResource } from '@/api/resource';
import { useUnits } from '@/api/units';
import { useHasPermission } from '@/app/session';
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

export type ProposalItemView = AaoProposalItem & {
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

  const [alarm, setAlarm] = useState(true);
  const [assigning, setAssigning] = useState<ReadonlySet<string>>(new Set());
  const [results, setResults] = useState<{ alarmed: boolean; list: AssignResult[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const items: ProposalItemView[] = (proposal.data?.items ?? []).map((it) => {
    const m = more.byItem.get(it.item_id);
    return {
      ...it,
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
        setResults({
          alarmed,
          list: answers.map((a) => ({
            unitId: a.unit_id,
            label: labels.get(a.unit_id) ?? a.unit_id,
            outcome: a.outcome,
            error: a.error,
          })),
        });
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

  // Every unit the proposal names, substitutes included, in item order.
  const proposed = items.flatMap((it) => [...it.proposed, ...it.substitutes]);

  return {
    mission,
    offline,
    loading: path !== null && proposal.data === undefined && proposal.error === null,
    status: proposal.data?.status,
    items,
    proposed,
    reload,
    loadMore,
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
