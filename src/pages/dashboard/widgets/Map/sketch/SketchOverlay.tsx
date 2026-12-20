import type { Map as MapLibreMap } from 'maplibre-gl';
import { lazy, Suspense, useMemo, useState } from 'react';
import { type SketchTimelinePoint, useSketchTimelinePoint } from '@/api/sketches';
import Alert from '@/components/Alert';
import SymbolIcon from '@/components/symbols/SymbolIcon';
import { useSelectedScope } from '@/data/selectedScope';
import { useWidgetState } from '../../widgetState';
import { isShapeHidden, type SketchView, withHiddenFolders, withSubScopes } from './model';
import { useHidden } from './prefs';
import ShapePanel from './ShapePanel';
import styles from './Sketch.module.scss';
import TimelineBar from './TimelineBar';
import { useSketch } from './useSketch';
import { useSketchLayers } from './useSketchLayers';
import { useSubScopes } from './useSubScopes';

// Terra Draw loads with the first switch to Edit, not with the map.
const SketchEditing = lazy(() => import('./SketchEditing'));

type Mode = 'view' | 'edit' | 'timeline';
const parseMode = (v: unknown): Mode | undefined =>
  v === 'view' || v === 'edit' || v === 'timeline' ? v : undefined;

const noIds: ReadonlySet<string> = new Set();
const emptyView: SketchView = { shapes: [], groups: [] };
const noRows = { shapes: [], groups: [] };

// The scope's sketch over the map: View shows it, Edit draws (editable maps
// only), Timeline steps through its past states read-only. onPastChange gets
// the time of the past state shown, or null for the live map, so the map can
// show the units where they were then.
export default function SketchOverlay({
  map,
  styleLoads,
  editable,
  onPastChange,
}: {
  map: MapLibreMap | null;
  styleLoads: number;
  editable: boolean;
  onPastChange?: (at: string | null) => void;
}) {
  const sketch = useSketch();
  const [storedMode, setMode] = useWidgetState<Mode>('sketchMode', 'view', parseMode);
  const mode = storedMode === 'edit' && !editable ? 'view' : storedMode;
  const [pointId, setPointId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [owned, setOwned] = useState<ReadonlySet<string>>(noIds);
  const scope = useSelectedScope().scopeId;
  const { hidden, toggle, showAll } = useHidden(scope);

  const point = useSketchTimelinePoint(mode === 'timeline' ? pointId : null);
  const past = mode === 'timeline' && pointId !== null;
  // A past state not loaded yet shows nothing rather than the latest.
  const own: SketchView = past ? (point.data?.snapshot ?? emptyView) : sketch.view;
  const editing = mode === 'edit';
  const visibleShapes = useMemo(
    () => own.shapes.filter((s) => !isShapeHidden(hidden, own.groups, s)),
    [own, hidden],
  );
  // The sub scopes' sketches as they are now, so not with a past state.
  const subScopes = useSubScopes(scope, sketch.canView);
  const { view: shown, foreign } = useMemo(
    () => withSubScopes(own, past ? noRows : subScopes.rows, subScopes.scopes),
    [own, past, subScopes.rows, subScopes.scopes],
  );
  const shownHidden = useMemo(
    () => withHiddenFolders(hidden, shown, hidden.scopes ?? []),
    [hidden, shown],
  );

  useSketchLayers(
    map,
    styleLoads,
    shown.shapes,
    shown.groups,
    shownHidden,
    editing ? null : selectedId,
    editing ? owned : noIds,
  );

  if (!sketch.canView) return null;

  // The point's last change made the state it shows; a change group open
  // then still collected changes after it was created.
  const choosePoint = (p: SketchTimelinePoint | null) => {
    setPointId(p?.id ?? null);
    onPastChange?.(p?.updated_at ?? null);
  };
  const switchMode = (m: Mode) => {
    setMode(m);
    setSelectedId(null);
    if (m !== 'timeline') choosePoint(null);
  };
  const modeButton = (m: Mode, icon: string, label: string, disabled = false, hint?: string) => (
    <button
      type="button"
      className={styles.iconButton}
      aria-pressed={mode === m}
      aria-label={label}
      title={hint ?? label}
      disabled={disabled}
      onClick={() => switchMode(m)}
    >
      <SymbolIcon name={icon} />
    </button>
  );
  const hiddenCount = hidden.shapes.length + hidden.groups.length;

  return (
    <>
      <div className={styles.modes} role="toolbar" aria-label="Sketch">
        {modeButton('view', 'map', 'View sketch')}
        {editable &&
          modeButton(
            'edit',
            'edit',
            'Edit sketch',
            !sketch.canEdit && mode !== 'edit',
            sketch.canEdit ? undefined : `Edit sketch: ${sketch.editHint ?? 'not allowed'}`,
          )}
        {modeButton('timeline', 'schedule', 'Timeline')}
        {hiddenCount > 0 && (
          <button
            type="button"
            className={styles.iconButton}
            title="Show every hidden shape and group"
            onClick={showAll}
          >
            <SymbolIcon name="visibility" />
            {hiddenCount} hidden
          </button>
        )}
      </div>

      {(sketch.error || sketch.loadError) && (
        <div className={styles.notice}>
          {sketch.error ? (
            <Alert severity="error" onClose={sketch.dismissError}>
              {sketch.error}
            </Alert>
          ) : (
            <Alert severity="warning">Sketch: {sketch.loadError}</Alert>
          )}
        </div>
      )}

      {mode === 'timeline' && (
        <TimelineBar pointId={pointId} onChange={choosePoint} loadError={point.error} />
      )}

      {editing && map && (
        <Suspense fallback={null}>
          <SketchEditing
            map={map}
            styleLoads={styleLoads}
            sketch={sketch}
            shapes={visibleShapes}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onOwned={setOwned}
          />
        </Suspense>
      )}

      <ShapePanel
        map={map}
        view={shown}
        foreign={foreign}
        hidden={shownHidden}
        onToggleHidden={toggle}
        selectedId={selectedId}
        onSelect={setSelectedId}
        edits={editing && sketch.canEdit ? sketch : null}
      />
    </>
  );
}
