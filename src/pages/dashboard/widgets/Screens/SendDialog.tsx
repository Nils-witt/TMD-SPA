import { useId, useState } from 'react';
import { useOverlays } from '@/api/maps';
import { useWmtsLayers } from '@/api/wmtsLayers';
import { type Screen, screensApi, type StateInput } from '@/api/screens';
import { sessionScopeName, useSession } from '@/app/session';
import ConfirmDialog from '@/components/ConfirmDialog';
import { FieldRow, SectionText } from '@/components/form';
import { useSelectedMission } from '@/data/selectedMissionContext';
import { useDashboard } from '@/pages/dashboard/dashboardContext';
import { useLayoutView } from '@/pages/dashboard/layoutContext';
import { type OpenMap, useOpenMaps } from '../Map/openMaps';
import { type SendKind, sendLabels } from './sendKinds';

const mapName = (maps: readonly OpenMap[], m: OpenMap) => {
  const { latitude, longitude, zoom } = m.read();
  const where = m.placement === 'window' ? 'in a window' : 'on the dashboard';
  return `Map ${maps.indexOf(m) + 1} ${where} (${latitude.toFixed(3)}, ${longitude.toFixed(3)}, zoom ${Math.round(zoom)})`;
};

// Sends what this window shows now to linked screens. They keep it until the
// next send: nothing follows by itself.
function SendDialog({
  kind,
  screens,
  selected,
  onDone,
  onCancel,
}: {
  kind: SendKind;
  // The linked ones.
  screens: readonly Screen[];
  selected: readonly string[];
  onDone: () => void;
  onCancel: () => void;
}) {
  const id = useId();
  const { session } = useSession();
  const { active, monitor } = useLayoutView();
  const { selectedId, selectedUnitId } = useDashboard();
  const { mission } = useSelectedMission();
  const maps = useOpenMaps();
  const { overlays } = useOverlays();
  const { items: wmtsLayers } = useWmtsLayers();
  const [chosen, setChosen] = useState<ReadonlySet<string>>(
    // Of several, the operator picks: a display may stand anywhere.
    () =>
      new Set(selected.length === 0 && screens.length === 1 ? screens.map((s) => s.id) : selected),
  );
  const [mapId, setMapId] = useState<number | null>(null);
  const map = maps.find((m) => m.id === mapId) ?? maps[0];
  const targets = screens.filter((s) => chosen.has(s.id));

  const toggle = (screen: string) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (!next.delete(screen)) next.add(screen);
      return next;
    });

  const input = (): StateInput | null => {
    if (kind === 'layout') return monitor && { layout: { widgets: monitor.widgets } };
    if (kind === 'map') return map ? { map: map.read() } : null;
    if (selectedId === null) return { selection: null };
    return {
      selection: {
        mission_id: selectedId,
        ...(selectedUnitId !== null && { unit_id: selectedUnitId }),
      },
    };
  };

  const send = async () => {
    const body = input();
    if (!body) return;
    const results = await Promise.allSettled(targets.map((s) => screensApi.send(s.id, body)));
    const failed = results.flatMap((r, i) =>
      r.status === 'rejected' ? [`${targets[i]?.name}: ${(r.reason as Error).message}`] : [],
    );
    if (failed.length > 0) throw new Error(failed.join(' '));
    onDone();
  };

  const names = new Map(
    [...(overlays?.overlays ?? []), ...wmtsLayers].map((o) => [o.id, o.name || o.id]),
  );
  const shown =
    kind === 'map' && map ? map.read().overlays.map((o) => names.get(o.id) ?? o.id) : [];

  return (
    <ConfirmDialog
      title={`Send ${sendLabels[kind].toLowerCase()} to screens`}
      message={
        <>
          {kind === 'layout' && (
            <SectionText>
              {monitor
                ? `The layout “${active.name}”${active.monitors.length > 1 ? `, monitor ${monitor.name}` : ''}, as it is now. Later changes need another send.`
                : 'Choose the monitor of this window first.'}
            </SectionText>
          )}
          {kind === 'selection' && (
            <SectionText>
              {selectedId === null
                ? 'No mission is selected here: the screens will show none.'
                : `The selected mission${mission ? ` “${mission.occurred_event}”` : ''}${selectedUnitId === null ? '' : ' and unit'}. A map moves there.`}
            </SectionText>
          )}
          {kind === 'map' &&
            (map ? (
              <>
                {maps.length > 1 && (
                  <FieldRow id={`${id}-map`} label="Map">
                    <select
                      id={`${id}-map`}
                      className="grow"
                      value={map.id}
                      onChange={(e) => setMapId(Number(e.target.value))}
                    >
                      {maps.map((m) => (
                        <option key={m.id} value={m.id}>
                          {mapName(maps, m)}
                        </option>
                      ))}
                    </select>
                  </FieldRow>
                )}
                <SectionText>
                  Where the map is now, with{' '}
                  {shown.length === 0 ? 'no overlays' : `the overlays ${shown.join(', ')}`}. Every
                  map of the screen shows it, and everyone in front of it sees these overlays.
                </SectionText>
              </>
            ) : (
              <SectionText>No map is open in this window.</SectionText>
            ))}
          {screens.length === 0 ? (
            <SectionText>No screen is linked to {sessionScopeName(session)}.</SectionText>
          ) : (
            screens.map((s) => (
              <label key={s.id}>
                <input type="checkbox" checked={chosen.has(s.id)} onChange={() => toggle(s.id)} />{' '}
                <span translate="no">{s.name}</span>
              </label>
            ))
          )}
        </>
      }
      confirmLabel={`Send ${sendLabels[kind]}`}
      canConfirm={targets.length > 0 && input() !== null}
      onConfirm={send}
      onCancel={onCancel}
    />
  );
}

export default SendDialog;
