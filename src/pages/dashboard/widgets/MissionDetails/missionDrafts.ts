import { useEffect, useSyncExternalStore } from 'react';
import type { Mission } from '@/api/missions';

// The unsaved edits of the mission forms open in this window, so the Map can
// show a mission as it will be once saved (its option show-unsaved). A form
// registers only while it has edits; with several forms of one mission, the
// one registered last wins. Channels sharing the event drafts bring in the
// drafts of the other monitors' windows (setRemoteMissionDrafts); this
// window's own win over them.

export type MissionDraft = Partial<
  Pick<
    Mission,
    | 'occurred_event'
    | 'status'
    | 'mission_type'
    | 'address_street'
    | 'address_house_number'
    | 'address_object_name'
    | 'address_coordinates'
  >
>;

// By mission id; plain, so it can be posted to other windows.
export type MissionDrafts = Record<string, MissionDraft>;

type Entry = { missionId: string; draft: MissionDraft };

let entries: Entry[] = [];
// Keyed by where they came from, such as a channel and a window in it.
const remote = new Map<string, MissionDrafts>();
// Rebuilt on each change, so useSyncExternalStore sees a new snapshot.
let local: MissionDrafts = {};
let snapshot: ReadonlyMap<string, MissionDraft> = new Map();
const listeners = new Set<() => void>();

function emit(localChanged: boolean) {
  if (localChanged) local = Object.fromEntries(entries.map((e) => [e.missionId, e.draft]));
  const all = new Map<string, MissionDraft>();
  for (const drafts of remote.values()) {
    for (const [id, d] of Object.entries(drafts)) all.set(id, d);
  }
  for (const [id, d] of Object.entries(local)) all.set(id, d);
  snapshot = all;
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

// draft null: nothing unsaved. Pass a memoized draft, as each new one
// re-registers.
export function useRegisterMissionDraft(missionId: string | null, draft: MissionDraft | null) {
  useEffect(() => {
    if (missionId === null || draft === null) return;
    const entry = { missionId, draft };
    entries = [...entries, entry];
    emit(true);
    return () => {
      entries = entries.filter((e) => e !== entry);
      emit(true);
    };
  }, [missionId, draft]);
}

// null or empty drafts forget the source's.
export function setRemoteMissionDrafts(source: string, drafts: MissionDrafts | null) {
  if (!drafts || Object.keys(drafts).length === 0) {
    if (!remote.delete(source)) return;
  } else {
    remote.set(source, drafts);
  }
  emit(false);
}

// This window's own drafts only, the ones it shares; the same object until
// they change.
export const localMissionDrafts = () => local;

// Called after any change, local or remote; compare localMissionDrafts() to
// see whether this window's own changed.
export const subscribeMissionDrafts = subscribe;

const getSnapshot = () => snapshot;

// This window's drafts and those channels brought in.
export const useMissionDrafts = () => useSyncExternalStore(subscribe, getSnapshot);
