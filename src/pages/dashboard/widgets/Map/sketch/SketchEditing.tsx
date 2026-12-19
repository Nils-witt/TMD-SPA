import type { Map as MapLibreMap } from 'maplibre-gl';
import { useEffect, useId, useMemo, useState } from 'react';
import {
  defaultFillOpacity,
  fillOpacityOf,
  isSketchArea,
  maxSketchDescriptionLength,
  sketchActionLabels,
  sketchKindLabels,
  useSketchHistory,
} from '@/api/sketches';
import ConfirmDialog from '@/components/ConfirmDialog';
import { FieldRow, SectionText } from '@/components/form';
import SymbolIcon from '@/components/symbols/SymbolIcon';
import { type DrawnShape, type SketchTool, useSketchEditor } from './editor';
import { measure, vertexCount } from './geometry';
import { nextShapeName, type ShapeRow, toShapeInput } from './model';
import { defaultColors, isColor, maxColors, useColorPresets, useLastSign } from './prefs';
import ShapeDialog from './ShapeDialog';
import { signLabel, showsName } from './signs';
import type { Sketch } from './useSketch';
import ShapeMark from './ShapeMark';
import styles from './Sketch.module.scss';

const toolButtons: { tool: SketchTool; icon: string; label: string }[] = [
  { tool: 'select', icon: 'arrow_selector_tool', label: 'Select' },
  { tool: 'point', icon: 'radio_button_checked', label: 'Point' },
  { tool: 'linestring', icon: 'timeline', label: 'Line' },
  { tool: 'polygon', icon: 'pentagon', label: 'Polygon' },
  { tool: 'rectangle', icon: 'rectangle', label: 'Rectangle' },
  { tool: 'circle', icon: 'circle', label: 'Circle' },
  { tool: 'freehand', icon: 'gesture', label: 'Freehand' },
  { tool: 'sign', icon: 'shield', label: 'Tactical sign' },
];

const timeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'short' });

type Props = {
  map: MapLibreMap;
  styleLoads: number;
  sketch: Sketch;
  // The shapes not hidden, which the editor draws.
  shapes: readonly ShapeRow[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  // The shapes the editor draws, which the map's layers leave out.
  onOwned: (ids: ReadonlySet<string>) => void;
};

type Dialog =
  | { kind: 'new'; shape: DrawnShape }
  | { kind: 'edit'; shape: ShapeRow }
  | { kind: 'clear' }
  | { kind: 'discard' }
  | { kind: 'colors' };

// The edit mode: the tools at the left, Terra Draw on the map, and the
// change group bar at the bottom.
export default function SketchEditing({
  map,
  styleLoads,
  sketch,
  shapes,
  selectedId,
  onSelect,
  onOwned,
}: Props) {
  const [tool, setTool] = useState<SketchTool>('select');
  const [presets, setPresets] = useColorPresets();
  const [color, setColor] = useState<string>(presets[0] ?? defaultColors[0]);
  const [fill, setFill] = useState(true);
  const [fillOpacity, setFillOpacity] = useState(defaultFillOpacity);
  const [lastSign, setLastSign] = useLastSign();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [description, setDescription] = useState('');
  const selected = sketch.view.shapes.find((s) => s.id === selectedId) ?? null;
  const canEdit = sketch.canEdit;
  // The slider starts from a newly selected area's opacity, so a drag
  // changes it from what it is.
  const [opacityOf, setOpacityOf] = useState(selectedId);
  if (opacityOf !== selectedId) {
    setOpacityOf(selectedId);
    if (selected && isSketchArea(selected.kind)) setFillOpacity(fillOpacityOf(selected));
  }

  const editor = useSketchEditor({
    map,
    styleLoads,
    active: canEdit,
    shapes,
    tool,
    color,
    fill,
    fillOpacity,
    selectedId,
    onDrawn: (shape) => setDialog({ kind: 'new', shape }),
    onEdited: (shape) => {
      const s = sketch.view.shapes.find((x) => x.id === shape.id);
      if (s)
        sketch.putShape(s.id, {
          ...toShapeInput(s),
          geometry: shape.geometry,
          radius: shape.radius,
        });
    },
    onSelect,
  });
  const { owned } = editor;
  useEffect(() => onOwned(owned), [owned, onOwned]);
  useEffect(() => () => onOwned(new Set()), [onOwned]);

  const update = (s: ShapeRow, patch: Partial<ShapeRow>) =>
    sketch.putShape(s.id, { ...toShapeInput(s), ...patch });
  const remove = (s: ShapeRow) => {
    sketch.deleteShape(s.id);
    onSelect(null);
  };

  // Delete removes the selected shape, outside a text field.
  useEffect(() => {
    if (!selected || !canEdit) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      const t = e.target as HTMLElement | null;
      if (t?.closest('input, textarea, select, [contenteditable="true"], dialog')) return;
      e.preventDefault();
      sketch.deleteShape(selected.id);
      onSelect(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, canEdit, sketch, onSelect]);

  // An open change group lives on in IndexedDB, but the user may not know.
  const pendingOps = sketch.group?.ops.length ?? 0;
  useEffect(() => {
    if (pendingOps === 0) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [pendingOps]);

  const pickColor = (c: string) => {
    setColor(c);
    if (selected && selected.color !== c) update(selected, { color: c });
  };
  const toggleFill = () => {
    setFill(!fill);
    if (selected && isSketchArea(selected.kind)) update(selected, { fill: !fill });
  };
  // Written once the slider is let go, not for every step of a drag.
  const commitOpacity = () => {
    if (selected && isSketchArea(selected.kind) && fillOpacityOf(selected) !== fillOpacity)
      update(selected, { fill_opacity: fillOpacity });
  };

  const newName = (shape: DrawnShape) =>
    shape.kind === 'sign'
      ? showsName(lastSign) && lastSign.name
        ? lastSign.name
        : signLabel(lastSign)
      : nextShapeName(sketch.view.shapes, shape.kind);

  return (
    <>
      <aside className={styles.sidebar} aria-label="Drawing tools">
        {!canEdit && sketch.editHint && (
          <p className={styles.muted} role="status">
            Read-only: {sketch.editHint}
          </p>
        )}
        <section className={styles.stack}>
          <h3 className={styles.heading}>Tools</h3>
          <div className={styles.tools} role="toolbar" aria-label="Tools">
            {toolButtons.map((t) => (
              <button
                key={t.tool}
                type="button"
                className={styles.iconButton}
                aria-pressed={tool === t.tool}
                aria-label={t.label}
                title={t.label}
                disabled={!canEdit}
                onClick={() => setTool(t.tool)}
              >
                <SymbolIcon name={t.icon} />
              </button>
            ))}
          </div>
        </section>
        <section className={styles.stack}>
          <h3 className={styles.heading}>Colour</h3>
          <div className={styles.colors}>
            {presets.map((c, i) => (
              <button
                key={`${c}-${i}`}
                type="button"
                className={styles.swatch}
                style={{ '--swatch': c } as React.CSSProperties}
                aria-pressed={color === c}
                aria-label={`Colour ${c}`}
                title={c}
                onClick={() => pickColor(c)}
              />
            ))}
            <input
              type="color"
              className={styles.colorInput}
              aria-label="Custom colour"
              title="Custom colour"
              value={color}
              onChange={(e) => pickColor(e.target.value.toLowerCase())}
            />
            <button
              type="button"
              className={styles.iconButton}
              aria-label="Edit colour presets"
              title="Edit presets"
              onClick={() => setDialog({ kind: 'colors' })}
            >
              <SymbolIcon name="palette" />
            </button>
          </div>
          <label className={styles.row}>
            <input type="checkbox" checked={fill} onChange={toggleFill} />
            Fill areas
          </label>
          <label className={styles.row}>
            <span>Opacity</span>
            <input
              type="range"
              className={styles.opacitySlider}
              min={0}
              max={1}
              step={0.05}
              value={fillOpacity}
              disabled={!fill}
              onChange={(e) => setFillOpacity(Number(e.target.value))}
              onPointerUp={commitOpacity}
              onKeyUp={commitOpacity}
              onBlur={commitOpacity}
            />
            <output className={`${styles.muted} ${styles.percent}`}>
              {Math.round(fillOpacity * 100)}%
            </output>
          </label>
        </section>
        {selected && (
          <section className={styles.stack} aria-label="Selected shape">
            <h3 className={styles.heading}>Selected</h3>
            <div className={styles.row}>
              <ShapeMark shape={selected} />
              <strong className={`${styles.grow} ${styles.ellipsis}`} title={selected.name}>
                {selected.name}
              </strong>
            </div>
            <span className={styles.muted}>
              {sketchKindLabels[selected.kind]} · {measure(selected.kind, selected.geometry)}
              {selected.kind !== 'point' && selected.kind !== 'sign'
                ? ` · ${vertexCount(selected.geometry)} points`
                : ''}
            </span>
            <div className={styles.row}>
              <button
                type="button"
                className={styles.iconButton}
                disabled={!canEdit}
                onClick={() => setDialog({ kind: 'edit', shape: selected })}
              >
                <SymbolIcon name="edit" />
                {selected.kind === 'sign' ? 'Edit' : 'Rename'}
              </button>
              <button
                type="button"
                className={`${styles.iconButton} ${styles.danger}`}
                disabled={!canEdit}
                onClick={() => remove(selected)}
              >
                <SymbolIcon name="delete" />
                Delete
              </button>
            </div>
          </section>
        )}
        <section className={styles.stack}>
          <h3 className={styles.heading}>Changes</h3>
          {sketch.group ? (
            <span className={styles.muted}>A change group is open; see below.</span>
          ) : (
            <button
              type="button"
              className={styles.iconButton}
              disabled={!canEdit}
              title="Collect changes and save them together"
              onClick={sketch.startGroup}
            >
              <SymbolIcon name="library_add" />
              Start change group
            </button>
          )}
          <button
            type="button"
            className={`${styles.iconButton} ${styles.danger}`}
            disabled={!canEdit || sketch.view.shapes.length + sketch.view.groups.length === 0}
            onClick={() => setDialog({ kind: 'clear' })}
          >
            <SymbolIcon name="delete_sweep" />
            Clear all
          </button>
        </section>
        <History />
      </aside>

      {sketch.group && (
        <form
          className={styles.bottomBar}
          aria-label="Change group"
          onSubmit={(e) => {
            e.preventDefault();
            void sketch.commitGroup(description).then((ok) => ok && setDescription(''));
          }}
        >
          <span>{pendingOps === 1 ? '1 change' : `${pendingOps} changes`} not yet saved</span>
          <input
            name="description"
            aria-label="Description of the changes"
            placeholder="Description (optional)…"
            autoComplete="off"
            maxLength={maxSketchDescriptionLength}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <button
            type="submit"
            className={styles.iconButton}
            aria-pressed
            disabled={!canEdit || sketch.committing}
          >
            {sketch.committing ? 'Saving…' : 'Commit'}
          </button>
          <button
            type="button"
            className={styles.iconButton}
            disabled={sketch.committing}
            onClick={() =>
              pendingOps === 0 ? sketch.discardGroup() : setDialog({ kind: 'discard' })
            }
          >
            Discard
          </button>
        </form>
      )}

      {dialog?.kind === 'new' && (
        <ShapeDialog
          title={`New ${sketchKindLabels[dialog.shape.kind].toLowerCase()}`}
          confirmLabel="Add"
          initialName={newName(dialog.shape)}
          initialSign={dialog.shape.kind === 'sign' ? lastSign : undefined}
          onCancel={() => {
            editor.discard(dialog.shape.id);
            setDialog(null);
          }}
          onConfirm={(name, sign) => {
            const s = dialog.shape;
            sketch.putShape(s.id, {
              group_id: null,
              name,
              kind: s.kind,
              geometry: s.geometry,
              color,
              fill: isSketchArea(s.kind) && fill,
              fill_opacity: isSketchArea(s.kind) ? fillOpacity : defaultFillOpacity,
              radius: s.radius,
              sign,
            });
            if (sign) setLastSign(sign);
            setDialog(null);
          }}
        />
      )}
      {dialog?.kind === 'edit' && (
        <ShapeDialog
          title={dialog.shape.kind === 'sign' ? 'Edit sign' : 'Rename shape'}
          confirmLabel="Save"
          shapeId={dialog.shape.id}
          initialName={dialog.shape.name}
          initialSign={dialog.shape.sign ?? undefined}
          onCancel={() => setDialog(null)}
          onConfirm={(name, sign) => {
            update(dialog.shape, { name, sign: dialog.shape.kind === 'sign' ? sign : null });
            if (sign) setLastSign(sign);
            setDialog(null);
          }}
        />
      )}
      {dialog?.kind === 'clear' && (
        <ConfirmDialog
          title="Clear all"
          message={
            <SectionText>
              Delete every shape and group of this sketch?
              {sketch.group ? ' The change group collects it until you commit.' : ''}
            </SectionText>
          }
          confirmLabel="Clear all"
          onConfirm={async () => {
            sketch.clear();
            onSelect(null);
            setDialog(null);
          }}
          onCancel={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'discard' && (
        <ConfirmDialog
          title="Discard changes"
          message={<SectionText>Discard the {pendingOps} changes not yet saved?</SectionText>}
          confirmLabel="Discard"
          onConfirm={async () => {
            sketch.discardGroup();
            setDescription('');
            setDialog(null);
          }}
          onCancel={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'colors' && (
        <ColorPresetsDialog
          presets={presets}
          onSave={(list) => {
            setPresets(list);
            setDialog(null);
          }}
          onReset={() => {
            setPresets(null);
            setDialog(null);
          }}
          onCancel={() => setDialog(null)}
        />
      )}
    </>
  );
}

function History() {
  const history = useSketchHistory(true);
  const entries = useMemo(
    () =>
      (history.data ?? [])
        .toSorted((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, 50),
    [history.data],
  );
  return (
    <details>
      <summary className={styles.heading}>History</summary>
      {history.error && <p className={styles.muted}>{history.error}</p>}
      {entries.length === 0 && !history.error ? (
        <p className={styles.muted}>No changes yet.</p>
      ) : (
        <ul className={styles.history}>
          {entries.map((e) => (
            <li key={e.id}>
              <div>
                {sketchActionLabels[e.action] ?? e.action}
                {e.changes.length === 1 ? ` · ${e.changes[0]?.name ?? ''}` : ''}
                {e.changes.length > 1 ? ` · ${e.changes.length} changes` : ''}
              </div>
              {e.description && <div>{e.description}</div>}
              <div className={styles.muted}>
                {timeFormat.format(new Date(e.created_at))} · {e.created_by}
              </div>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

function ColorPresetsDialog({
  presets,
  onSave,
  onReset,
  onCancel,
}: {
  presets: readonly string[];
  onSave: (list: string[]) => void;
  onReset: () => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [list, setList] = useState([...presets]);
  return (
    <ConfirmDialog
      title="Colour presets"
      confirmLabel="Save"
      onCancel={onCancel}
      onConfirm={async () => onSave(list.filter(isColor))}
      message={
        <>
          <SectionText>Kept in this browser; between 1 and {maxColors} colours.</SectionText>
          {list.map((c, i) => (
            <FieldRow key={i} id={`${id}-${i}`} label={`Colour ${i + 1}`}>
              <input
                id={`${id}-${i}`}
                type="color"
                value={c}
                onChange={(e) =>
                  setList(list.map((x, j) => (j === i ? e.target.value.toLowerCase() : x)))
                }
              />
              <button
                type="button"
                className={styles.iconButton}
                aria-label={`Remove colour ${i + 1}`}
                disabled={list.length <= 1}
                onClick={() => setList(list.filter((_, j) => j !== i))}
              >
                <SymbolIcon name="remove" />
              </button>
            </FieldRow>
          ))}
          <SectionText>
            <span className={styles.row}>
              <button
                type="button"
                className={styles.iconButton}
                disabled={list.length >= maxColors}
                onClick={() => setList([...list, '#000000'])}
              >
                <SymbolIcon name="add" />
                Add colour
              </button>
              <button type="button" className={styles.iconButton} onClick={onReset}>
                Reset to defaults
              </button>
            </span>
          </SectionText>
        </>
      }
    />
  );
}
