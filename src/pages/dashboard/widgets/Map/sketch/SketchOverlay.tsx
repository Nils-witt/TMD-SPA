import type { Map as MapLibreMap } from 'maplibre-gl';
import { lazy, Suspense, useMemo, useState } from 'react';
import { useSketchTimelinePoint } from '@/api/sketches';
import Alert from '@/components/Alert';
import SymbolIcon from '@/components/symbols/SymbolIcon';
import { useSelectedScope } from '@/data/selectedScope';
import { useWidgetState } from '../../widgetState';
import { isShapeHidden, type SketchView } from './model';
import { useHidden } from './prefs';
import ShapePanel from './ShapePanel';
import styles from './Sketch.module.scss';
import TimelineBar from './TimelineBar';
import { useSketch } from './useSketch';
import { useSketchLayers } from './useSketchLayers';

// Terra Draw loads with the first switch to Edit, not with the map.
const SketchEditing = lazy(() => import('./SketchEditing'));

type Mode = 'view' | 'edit' | 'timeline';
const parseMode = (v: unknown): Mode | undefined =>
  v === 'view' || v === 'edit' || v === 'timeline' ? v : undefined;

const noIds: ReadonlySet<string> = new Set();
const emptyView: SketchView = { shapes: [], groups: [] };

// The scope's sketch over the map: View shows it, Edit draws (editable maps
// only), Timeline steps through its past states read-only.
export default function SketchOverlay({
  map,
  styleLoads,
  editable,
}: {
  map: MapLibreMap | null;
  styleLoads: number;
  editable: boolean;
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
  const shown: SketchView = past ? (point.data?.snapshot ?? emptyView) : sketch.view;
  const editing = mode === 'edit';
  const visibleShapes = useMemo(
    () => shown.shapes.filter((s) => !isShapeHidden(hidden, shown.groups, s)),
    [shown, hidden],
  );

  useSketchLayers(
    map,
    styleLoads,
    shown.shapes,
    shown.groups,
    hidden,
    editing ? null : selectedId,
    editing ? owned : noIds,
  );

  if (!sketch.canView) return null;

  const switchMode = (m: Mode) => {
    setMode(m);
    setSelectedId(null);
    if (m !== 'timeline') setPointId(null);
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
        <TimelineBar pointId={pointId} onChange={setPointId} loadError={point.error} />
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
        hidden={hidden}
        onToggleHidden={toggle}
        selectedId={selectedId}
        onSelect={setSelectedId}
        edits={editing && sketch.canEdit ? sketch : null}
      />
    </>
  );
}
