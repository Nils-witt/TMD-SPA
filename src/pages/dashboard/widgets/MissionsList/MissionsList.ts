import { useMemo } from 'react';
import { type Mission, missionStatuses } from '@/api/missions';
import { useCatalogs } from '@/data/catalogContext';
import { useMissions } from '@/data/missionsContext';
import { useSelectedScope } from '@/data/selectedScope';
import { useDashboard } from '@/pages/dashboard/dashboardContext';
import { type MissionSort, sortMissions } from './missionSort';

export type MissionSection = { status: string; label: string; missions: Mission[] };

// A section per known status, in lifecycle order and including empty ones, then
// one per status unknown to this build that missions carry.
export function sectionsByStatus(missions: readonly Mission[]): MissionSection[] {
  const sections: MissionSection[] = missionStatuses.map((s) => ({
    status: s.value,
    label: s.label,
    missions: [],
  }));
  const byStatus = new Map(sections.map((s) => [s.status, s]));
  for (const m of missions) {
    let section = byStatus.get(m.status);
    if (!section) {
      section = { status: m.status, label: m.status, missions: [] };
      byStatus.set(m.status, section);
      sections.push(section);
    }
    section.missions.push(m);
  }
  return sections;
}

// `hidden` holds the statuses whose missions, and sections, are left out.
// Closed missions are loaded only if shown. currentScopeOnly leaves out the
// missions of other scopes than the selected one (null = Default). sort orders
// the list, or each section.
export function useMissionsListWidget(
  hidden: readonly string[],
  currentScopeOnly: boolean,
  sort: MissionSort,
) {
  const { items: loaded, error, loading } = useMissions({ closed: !hidden.includes('closed') });
  const { matches } = useSelectedScope();
  const all = useMemo(
    () => (currentScopeOnly ? loaded.filter((m) => matches(m.scope)) : loaded),
    [loaded, currentScopeOnly, matches],
  );
  // Keyed by content, as callers pass a new array each render.
  const hiddenKey = hidden.join('\n');
  const hiddenSet = useMemo(
    () => new Set(hiddenKey === '' ? [] : hiddenKey.split('\n')),
    [hiddenKey],
  );
  const { missionTypes } = useCatalogs();
  const missions = useMemo(() => {
    const shown = hiddenSet.size === 0 ? all : all.filter((m) => !hiddenSet.has(m.status));
    return sortMissions(shown, sort, missionTypes.byId);
  }, [all, hiddenSet, sort, missionTypes.byId]);
  const sections = useMemo(
    () => sectionsByStatus(missions).filter((s) => !hiddenSet.has(s.status)),
    [missions, hiddenSet],
  );
  const { selectedId, update } = useDashboard();
  const select = (id: string) => update({ selectedId: id });
  return { missions, sections, error, loading, selectedId, select };
}
