import { type FormEvent, useMemo, useState } from 'react';
import {
  createMission,
  type Mission,
  type MissionFields,
  type MissionStatus,
  patchMission,
} from '@/api/missions';
import { useReadOnly } from '@/api/connectivity';
import {
  missingMissionFields,
  type RequirableMissionField,
  useRequiredMissionFields,
} from '@/api/missionSettings';
import { useHasPermission } from '@/app/session';
import { useMissions } from '@/data/missionsContext';
import { useSelectedMission } from '@/data/selectedMissionContext';
import { useCatalogs } from '@/data/catalogContext';
import { type MissionScope, scopeTypeOf } from '@/api/catalogs';
import {
  defaultScopeName,
  scopeOptionLabel,
  scopeOptions,
  useSelectedScope,
} from '@/data/selectedScope';
import { useDashboard } from '@/pages/dashboard/dashboardContext';
import type { AddressField } from '../shared/AddressSuggest';
import type { AddressKey } from '../shared/addressEdits';
import { type MissionDraft, useRegisterMissionDraft } from './missionDrafts';

export type TextKey =
  | 'occurred_event'
  | 'status'
  | 'address_street'
  | 'address_house_number'
  | 'address_city'
  | 'address_district'
  | 'address_object_name'
  | 'destination_street'
  | 'destination_house_number'
  | 'destination_city'
  | 'destination_district'
  | 'destination_object_name'
  | 'callee'
  | 'callee_phone';

// The mission's address and its destination share their fields.
export type AddressKind = 'address' | 'destination';
export type CoordKey = 'lat' | 'lon' | 'destination_lat' | 'destination_lon';

const coordFields = {
  address: { lat: 'lat', lon: 'lon', field: 'address_coordinates' },
  destination: { lat: 'destination_lat', lon: 'destination_lon', field: 'destination_coordinates' },
} as const satisfies Record<
  AddressKind,
  { lat: CoordKey; lon: CoordKey; field: 'address_coordinates' | 'destination_coordinates' }
>;
const addressKinds = Object.keys(coordFields) as AddressKind[];
// Each coordinate key's stored field and axis.
const coordSource = Object.fromEntries(
  addressKinds.flatMap((a) =>
    (['lat', 'lon'] as const).map((axis) => [coordFields[a][axis], [coordFields[a].field, axis]]),
  ),
) as Record<CoordKey, ['address_coordinates' | 'destination_coordinates', 'lat' | 'lon']>;
const isCoordKey = (k: string): k is CoordKey => k in coordSource;

// The coordinate key of kind a for lat or lon.
export const coordKey = (a: AddressKind, k: 'lat' | 'lon'): CoordKey => coordFields[a][k];

// The field of kind a that admins can require for k: both coordinates are one.
export const requirableKey = (a: AddressKind, k: AddressKey): RequirableMissionField =>
  k === 'lat' || k === 'lon' ? coordFields[a].field : `${a}_${k}`;

// The text key of kind a's field f.
export const addressKey = (a: AddressKind, f: AddressField): TextKey => `${a}_${f}`;

// What is typed but not saved; every other field shows the mission's current
// value, so changes others save show up on reload. Coordinates are edited as
// text and parsed on save.
type Edits = Partial<Record<TextKey | CoordKey, string>>;

const coordText = (v: number | undefined) => (v === undefined ? '' : String(v));

// Blank is null (unknown); range checks are left to the API.
function parseCoord(text: string, label: string): number | null {
  if (text.trim() === '') return null;
  const v = Number(text.trim().replace(',', '.'));
  if (!Number.isFinite(v)) throw new Error(`${label} must be a number`);
  return v;
}

type FormBase = Required<
  Pick<Mission, TextKey | 'mission_type' | 'address_coordinates' | 'destination_coordinates'>
>;

const blank: FormBase = {
  occurred_event: '',
  status: 'draft',
  mission_type: null,
  address_street: '',
  address_house_number: '',
  address_city: '',
  address_district: '',
  address_object_name: '',
  address_coordinates: null,
  destination_street: '',
  destination_house_number: '',
  destination_city: '',
  destination_district: '',
  destination_object_name: '',
  destination_coordinates: null,
  callee: '',
  callee_phone: '',
};

// The API creates a mission as draft; the form proposes open, so a mission is
// live unless kept as draft on purpose.
const blankNew: FormBase = { ...blank, status: 'open' };

// Edits are kept until save sends them in one request. A closed mission is
// read-only. The occurred event can never be saved empty. Closing is final, so
// a save that closes the mission waits for confirmClose.
export function useMissionForm(mission: Mission | null, onSaved: (m: Mission) => Promise<void>) {
  const [edits, setEdits] = useState<Edits>({});
  // undefined while unchanged.
  const [typeEdit, setTypeEdit] = useState<string | null | undefined>(undefined);
  // undefined while unchanged; null is Default.
  const [scopeEdit, setScopeEdit] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The request waiting for the confirmation of closing.
  const [pendingClose, setPendingClose] = useState<MissionFields | null>(null);
  // The request waiting for the confirmation of moving the mission to
  // another scope, where this session no longer sees it.
  const [pendingMove, setPendingMove] = useState<MissionFields | null>(null);
  // Changes whenever edits are discarded, so inputs holding state of their own,
  // as the mission type's group, drop it too.
  const [resetKey, setResetKey] = useState(0);
  const creating = mission === null;
  const noChanges = useReadOnly();
  const { scopeId } = useSelectedScope();
  const { scopes } = useCatalogs();
  const closed = mission?.status === 'closed';
  // Offline nothing can be saved, a new mission neither, nor without
  // missions.edit.
  const canEdit = useHasPermission('missions.edit');
  // New missions are created in the session's scope; moving one needs
  // missions.manage.
  const canMove = useHasPermission('missions.manage');
  const scopeLocked = creating || !canMove;
  const readOnly = closed || noChanges || !canEdit;
  // Missions replicated before the API had a destination lack it.
  const base: FormBase = mission ? { ...blank, ...mission } : blankNew;

  const value = (k: TextKey) => edits[k] ?? base[k];
  const storedCoord = (m: FormBase, k: CoordKey) => {
    const [field, axis] = coordSource[k];
    return coordText(m[field]?.[axis]);
  };
  const coordValue = (k: CoordKey) => edits[k] ?? storedCoord(base, k);
  const set = (k: TextKey | CoordKey, v: string) => setEdits((e) => ({ ...e, [k]: v }));
  const typeValue = typeEdit === undefined ? base.mission_type : typeEdit;
  const typeChanged = typeEdit !== undefined && typeEdit !== base.mission_type;
  // A new mission starts in the tab's scope.
  const baseScope = creating ? scopeId : (mission.scope ?? null);
  const scopeValue = scopeEdit === undefined ? baseScope : scopeEdit;
  const scopeChanged = scopeEdit !== undefined && scopeEdit !== baseScope;

  const changedText = (Object.keys(edits) as (TextKey | CoordKey)[]).filter(
    (k): k is TextKey => !isCoordKey(k) && edits[k] !== base[k],
  );
  const changedCoords = addressKinds.filter((a) =>
    [coordFields[a].lat, coordFields[a].lon].some(
      (k) => edits[k] !== undefined && edits[k] !== storedCoord(base, k),
    ),
  );
  const dirty = changedText.length > 0 || changedCoords.length > 0 || typeChanged || scopeChanged;
  // The fields the admins require of a new mission; an existing one is not
  // held to them. Coordinates count once both are typed; save parses them.
  const requiredFields = useRequiredMissionFields();
  const typedCoords = (a: AddressKind) => {
    const { lat, lon } = coordFields[a];
    return coordValue(lat).trim() && coordValue(lon).trim() ? { lat: 0, lon: 0 } : null;
  };
  const missing = creating
    ? missingMissionFields(
        {
          ...base,
          ...edits,
          status: undefined,
          mission_type: typeValue,
          address_coordinates: typedCoords('address'),
          destination_coordinates: typedCoords('destination'),
        },
        requiredFields,
      )
    : [];
  const required = (k: RequirableMissionField) => creating && requiredFields.includes(k);
  const canSubmit = dirty && value('occurred_event').trim() !== '' && missing.length === 0;

  // What the Map shows before the save. Coordinates only once both parse (or
  // both are blank), so a half-typed one doesn't move the pin.
  // Computed from the state itself rather than the derived values above,
  // which are new on every render.
  const draft = useMemo<MissionDraft | null>(() => {
    if (!mission || !dirty) return null;
    const d: Record<string, unknown> = {};
    for (const k of Object.keys(edits) as (TextKey | CoordKey)[]) {
      if (!isCoordKey(k) && edits[k] !== mission[k]) d[k] = edits[k];
    }
    if (typeEdit !== undefined && typeEdit !== mission.mission_type) d.mission_type = typeEdit;
    const coord = (k: 'lat' | 'lon') => edits[k] ?? coordText(mission.address_coordinates?.[k]);
    const coordEdited = (['lat', 'lon'] as const).some(
      (k) => edits[k] !== undefined && edits[k] !== coordText(mission.address_coordinates?.[k]),
    );
    if (coordEdited) {
      try {
        const lat = parseCoord(coord('lat'), 'Latitude');
        const lon = parseCoord(coord('lon'), 'Longitude');
        if (lat === null && lon === null) d.address_coordinates = null;
        else if (lat !== null && lon !== null) d.address_coordinates = { lat, lon };
      } catch {
        // Not a number yet.
      }
    }
    return d as MissionDraft;
  }, [mission, dirty, edits, typeEdit]);
  useRegisterMissionDraft(mission?.id ?? null, draft);

  // Unless they changed again meanwhile.
  const drop = (
    sent: Edits,
    sentType: string | null | undefined,
    sentScope: string | null | undefined,
  ) => {
    setEdits((e) => {
      const next = { ...e };
      for (const [k, v] of Object.entries(sent) as [keyof Edits, string][]) {
        if (next[k] === v) delete next[k];
      }
      return next;
    });
    setTypeEdit((t) => (t === sentType ? undefined : t));
    setScopeEdit((s) => (s === sentScope ? undefined : s));
  };

  const send = async (body: MissionFields) => {
    const sent = { ...edits };
    const sentType = typeEdit;
    const sentScope = scopeEdit;
    setBusy(true);
    try {
      if (creating) {
        // An unchanged status is not in body: the form's default still applies.
        const { status = base.status, scope: _scope, ...fields } = body;
        const draft = await createMission({
          ...fields,
          occurred_event: value('occurred_event'),
          scope: scopeValue,
        });
        let m = draft;
        if (status !== undefined && status !== 'draft') {
          try {
            m = await patchMission(draft.id, { status });
          } catch (err) {
            // The mission exists now, so the form must switch to it, or a
            // retry would create it twice. The status stays edited.
            const { status: _unsent, ...rest } = sent;
            drop(rest, sentType, sentScope);
            await onSaved(draft);
            throw new Error(
              `Created as draft, setting the status failed: ${(err as Error).message}`,
            );
          }
        }
        drop(sent, sentType, sentScope);
        setError(null);
        await onSaved(m);
        return;
      }
      const m = await patchMission(mission.id, body);
      drop(sent, sentType, sentScope);
      setError(null);
      await onSaved(m);
    } finally {
      setBusy(false);
    }
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit || busy) return;
    const body: Record<string, unknown> = {};
    for (const k of changedText) body[k] = edits[k];
    for (const a of changedCoords) {
      const [latLabel, lonLabel] =
        a === 'destination'
          ? ['Destination latitude', 'Destination longitude']
          : ['Latitude', 'Longitude'];
      let lat: number | null;
      let lon: number | null;
      try {
        lat = parseCoord(coordValue(coordFields[a].lat), latLabel);
        lon = parseCoord(coordValue(coordFields[a].lon), lonLabel);
      } catch (err) {
        setError((err as Error).message);
        return;
      }
      if ((lat === null) !== (lon === null)) {
        setError(`${latLabel} and longitude must be set together`);
        return;
      }
      body[coordFields[a].field] = lat === null || lon === null ? null : { lat, lon };
    }
    if (typeChanged) body.mission_type = typeEdit;
    if (scopeChanged) body.scope = scopeEdit;
    if (scopeChanged && !creating) {
      setPendingMove(body as MissionFields);
      return;
    }
    if (body.status === 'closed') {
      setPendingClose(body as MissionFields);
      return;
    }
    try {
      await send(body as MissionFields);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  // Closing still asks on its own.
  const confirmMove = async () => {
    if (pendingMove === null) return;
    const body = pendingMove;
    setPendingMove(null);
    if (body.status === 'closed') {
      setPendingClose(body);
      return;
    }
    await send(body);
  };

  // Rejects, so the dialog shows the error.
  const confirmClose = async () => {
    if (pendingClose === null) return;
    await send(pendingClose);
    setPendingClose(null);
  };

  // A new mission's form is cleared, an existing mission's fields go back to
  // the last saved state.
  const discard = () => {
    setEdits({});
    setTypeEdit(undefined);
    setScopeEdit(undefined);
    setError(null);
    setResetKey((k) => k + 1);
  };

  // Unique per mission.
  const id = (k: string) => `mission-${mission?.id ?? 'new'}-${k}`;

  return {
    creating,
    closed,
    readOnly,
    value,
    status: value('status') as MissionStatus,
    // A new mission is stored as draft first, so it can still be kept as one.
    storedStatus: creating ? 'draft' : base.status,
    coordValue,
    set,
    typeValue,
    setType: setTypeEdit,
    required,
    missing,
    dirty,
    canSubmit,
    busy,
    error,
    setError,
    save,
    discard,
    closing: pendingClose !== null,
    confirmClose,
    cancelClose: () => setPendingClose(null),
    moving: pendingMove !== null,
    confirmMove,
    cancelMove: () => setPendingMove(null),
    scopeLocked,
    resetKey,
    id,
    scopeValue,
    setScope: setScopeEdit,
    scopeChoices: scopeChoices(scopes.items, baseScope, scopeValue),
  };
}

// Default (null) first; a deleted scope the mission is still in is kept as an
// option named by its ID (its type unknown), so it shows instead of silently
// changing. name is the option's label, with the scope's type. A mission moves
// only to a scope of its current scope's type (the API answers 409 otherwise),
// so only those are offered; Default counts as production, and so does a
// scope this SPA does not know, so the API decides for a deleted one.
function scopeChoices(
  scopes: readonly MissionScope[],
  stored: string | null,
  current: string | null,
): { id: string | null; name: string }[] {
  const storedScope = stored === null ? undefined : scopes.find((s) => s.id === stored);
  const type = storedScope ? scopeTypeOf(storedScope) : 'production';
  const choices = [
    ...(type === 'production'
      ? [{ id: null, name: scopeOptionLabel({ name: defaultScopeName }) }]
      : []),
    ...scopeOptions(scopes)
      .filter(({ scope }) => scopeTypeOf(scope) === type)
      .map(({ scope, label }) => ({ id: scope.id, name: label })),
  ];
  for (const id of [stored, current])
    if (id && !choices.some((c) => c.id === id)) choices.push({ id, name: id });
  return choices;
}

// The missions are reloaded after a save, so every widget shows the change.
export function useMissionDetailsWidget() {
  const { update } = useDashboard();
  const { mission } = useSelectedMission();
  const missions = useMissions();

  const onSaved = () => missions.reload();
  const onCreated = async (m: Mission) => {
    await missions.reload();
    update({ selectedId: m.id });
  };

  return {
    mission,
    error: missions.error,
    loading: missions.loading,
    onSaved,
    onCreated,
  };
}
