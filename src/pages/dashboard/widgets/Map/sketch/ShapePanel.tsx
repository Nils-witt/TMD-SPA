import type { Map as MapLibreMap } from 'maplibre-gl';
import {
  type DragEvent,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  maxSketchGroupNameLength,
  type SketchGroupInput,
  type SketchShapeInput,
  uuidv7,
} from '@/api/sketches';
import ConfirmDialog from '@/components/ConfirmDialog';
import { FieldRow, SectionText } from '@/components/form';
import SymbolIcon from '@/components/symbols/SymbolIcon';
import { type BBox, bboxOf, bboxesIntersect, measure, unionBBox } from './geometry';
import {
  canMoveGroup,
  type GroupNode,
  type GroupRow,
  groupTree,
  type Hidden,
  isGroupHidden,
  isShapeHidden,
  scopeOfFolder,
  type ShapeRow,
  type SketchView,
  toGroupInput,
  toShapeInput,
} from './model';
import { focusPadding, type PanelSize, resizePanel } from './panelSize';
import { usePanelSize } from './prefs';
import ShapeMark from './ShapeMark';
import styles from './Sketch.module.scss';

type Edits = {
  putShape: (id: string, shape: SketchShapeInput) => void;
  putGroup: (id: string, group: SketchGroupInput) => void;
  deleteGroup: (id: string) => void;
};

type Props = {
  map: MapLibreMap | null;
  view: SketchView;
  // The ids of the sub scopes' folders, groups and shapes: read-only here.
  foreign: ReadonlySet<string>;
  hidden: Hidden;
  onToggleHidden: (kind: 'shapes' | 'groups', id: string) => void;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  // Without it, the tree only shows and hides.
  edits: Edits | null;
};

type Tab = 'view' | 'groups';
// A point fits any zoom; this is as close as a click takes the map.
const focusMaxZoom = 18;

// Every shape of the group and the groups below it.
const groupShapes = (n: GroupNode): ShapeRow[] => [...n.shapes, ...n.groups.flatMap(groupShapes)];
// What is dragged: a shape or a group, by id.
type Dragged = { kind: 'shape' | 'group'; id: string };
const dragType = 'application/x-universam-sketch';

function useViewBounds(map: MapLibreMap | null): BBox | null {
  const [bounds, setBounds] = useState<BBox | null>(null);
  useEffect(() => {
    if (!map) return;
    const read = () => {
      const b = map.getBounds();
      setBounds([b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
    };
    read();
    map.on('moveend', read);
    return () => {
      map.off('moveend', read);
    };
  }, [map]);
  return bounds;
}

// The panel at the map's right: the shapes in view with their length, area or
// position, and the tree of groups. Hiding is this user's, kept per scope.
export default function ShapePanel({
  map,
  view,
  foreign,
  hidden,
  onToggleHidden,
  selectedId,
  onSelect,
  edits,
}: Props) {
  const [open, setOpen] = useState(true);
  const [tab, setTab] = useState<Tab>('view');
  const bounds = useViewBounds(map);
  const tree = useMemo(() => groupTree(view), [view]);
  // A sub scope's shapes only once its folder is shown, as there may be many.
  const inView = useMemo(
    () =>
      bounds
        ? view.shapes.filter(
            (s) =>
              bboxesIntersect(bboxOf(s.geometry), bounds) &&
              !(foreign.has(s.id) && isShapeHidden(hidden, view.groups, s)),
          )
        : [],
    [view, foreign, hidden, bounds],
  );
  const [naming, setNaming] = useState<{ id: string; group: SketchGroupInput } | null>(null);
  const [deleting, setDeleting] = useState<GroupRow | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const panel = useRef<HTMLElement>(null);
  const resize = usePanelResize(panel);

  // Fits the map to a shape or group, beside the panel.
  const zoomTo = (box: BBox | null) => {
    if (!map || !box) return;
    const frame = map.getContainer().getBoundingClientRect();
    const p = panel.current?.getBoundingClientRect();
    const covered = p ? Math.max(0, frame.right - p.left) : 0;
    map.fitBounds(box, { padding: focusPadding(frame, covered), maxZoom: focusMaxZoom });
  };

  if (!open) {
    return (
      <div className={`${styles.panel} ${styles.collapsed}`}>
        <button
          type="button"
          className={styles.iconButton}
          aria-label="Show shapes panel"
          title="Shapes"
          onClick={() => setOpen(true)}
        >
          <SymbolIcon name="layers" />
        </button>
      </div>
    );
  }

  const moveShape = (s: ShapeRow, group: string | null) =>
    edits?.putShape(s.id, { ...toShapeInput(s), group_id: group });
  const moveGroup = (g: GroupRow, parent: string | null) => {
    if (canMoveGroup(view.groups, g.id, parent)) {
      edits?.putGroup(g.id, { ...toGroupInput(g), parent_id: parent });
    }
  };
  const drop = (target: string | null) => (e: DragEvent) => {
    e.preventDefault();
    // Else the list's own drop, the top level, follows a group's.
    e.stopPropagation();
    setDropTarget(null);
    let d: Dragged;
    try {
      d = JSON.parse(e.dataTransfer.getData(dragType)) as Dragged;
    } catch {
      return;
    }
    if (d.kind === 'shape') {
      const s = view.shapes.find((x) => x.id === d.id);
      if (s && s.group_id !== target) moveShape(s, target);
    } else {
      const g = view.groups.find((x) => x.id === d.id);
      if (g && g.parent_id !== target) moveGroup(g, target);
    }
  };
  const dropProps = (target: string | null) =>
    !edits
      ? {}
      : target !== null && foreign.has(target)
        ? // Nothing goes into a sub scope's sketch, nor through it to the top level.
          { onDragOver: (e: DragEvent) => e.stopPropagation() }
        : {
            onDragOver: (e: DragEvent) => {
              if (!e.dataTransfer.types.includes(dragType)) return;
              e.preventDefault();
              e.stopPropagation();
              setDropTarget(target ?? '');
            },
            onDragLeave: () => setDropTarget(null),
            onDrop: drop(target),
          };
  const dragProps = (d: Dragged) =>
    edits && !foreign.has(d.id)
      ? {
          draggable: true,
          onDragStart: (e: DragEvent) => {
            e.dataTransfer.setData(dragType, JSON.stringify(d));
            e.dataTransfer.effectAllowed = 'move';
          },
        }
      : {};

  const eye = (kind: 'shapes' | 'groups', id: string, name: string, isHidden: boolean) => (
    <button
      type="button"
      className={styles.iconButton}
      aria-pressed={isHidden}
      aria-label={isHidden ? `Show ${name}` : `Hide ${name}`}
      title={isHidden ? 'Show' : 'Hide'}
      onClick={() => onToggleHidden(kind, id)}
    >
      <SymbolIcon name={isHidden ? 'visibility_off' : 'visibility'} />
    </button>
  );

  const shapeItem = (s: ShapeRow, depth: number, inTree: boolean) => {
    const isHidden = isShapeHidden(hidden, view.groups, s);
    return (
      <li
        key={s.id}
        className={`${styles.item} ${s.id === selectedId ? styles.selected : ''} ${isHidden ? styles.hidden : ''}`}
        style={{ '--depth': depth } as React.CSSProperties}
        {...(inTree ? dragProps({ kind: 'shape', id: s.id }) : {})}
      >
        <button
          type="button"
          className={styles.itemButton}
          aria-current={s.id === selectedId}
          onClick={() => {
            if (s.id === selectedId) {
              onSelect(null);
              return;
            }
            onSelect(s.id);
            zoomTo(bboxOf(s.geometry));
          }}
        >
          <ShapeMark shape={s} />
          <span className={`${styles.grow} ${styles.ellipsis}`} title={s.name}>
            {s.name}
            {!inTree && (
              <span className={`${styles.muted} ${styles.ellipsis}`}>
                {' '}
                · {measure(s.kind, s.geometry)}
              </span>
            )}
          </span>
        </button>
        {eye('shapes', s.id, s.name, hidden.shapes.includes(s.id))}
      </li>
    );
  };

  const groupItems = (n: GroupNode, depth: number): React.ReactNode[] => {
    const g = n.group;
    const isHidden = isGroupHidden(hidden, view.groups, g.id);
    const scope = scopeOfFolder(g.id);
    return [
      <li
        key={g.id}
        className={`${styles.item} ${isHidden ? styles.hidden : ''} ${dropTarget === g.id ? styles.dropTarget : ''}`}
        style={{ '--depth': depth } as React.CSSProperties}
        {...dragProps({ kind: 'group', id: g.id })}
        {...dropProps(g.id)}
      >
        <button
          type="button"
          className={styles.itemButton}
          title={
            scope === null
              ? `Zoom to ${g.name}`
              : `Zoom to the sketch of the sub scope ${g.name} (read-only)`
          }
          onClick={() => zoomTo(unionBBox(groupShapes(n).map((x) => bboxOf(x.geometry))))}
        >
          <SymbolIcon name={scope === null ? 'folder' : 'account_tree'} />
          <span className={`${styles.grow} ${styles.ellipsis}`}>{g.name}</span>
        </button>
        {edits && !foreign.has(g.id) && (
          <>
            <button
              type="button"
              className={styles.iconButton}
              aria-label={`Rename ${g.name}`}
              title="Rename"
              onClick={() => setNaming({ id: g.id, group: toGroupInput(g) })}
            >
              <SymbolIcon name="edit" />
            </button>
            <button
              type="button"
              className={styles.iconButton}
              aria-label={`Delete ${g.name}`}
              title="Delete group"
              onClick={() => setDeleting(g)}
            >
              <SymbolIcon name="delete" />
            </button>
          </>
        )}
        {eye('groups', g.id, g.name, hidden.groups.includes(g.id))}
      </li>,
      ...n.groups.flatMap((c) => groupItems(c, depth + 1)),
      ...n.shapes.map((s) => shapeItem(s, depth + 1, true)),
    ];
  };

  return (
    <aside
      ref={panel}
      className={styles.panel}
      aria-label="Shapes"
      style={resize.size ? { width: resize.size.width, height: resize.size.height } : undefined}
    >
      <div className={styles.tabs} role="tablist">
        <button
          type="button"
          role="tab"
          className={styles.iconButton}
          aria-selected={tab === 'view'}
          onClick={() => setTab('view')}
        >
          In view
        </button>
        <button
          type="button"
          role="tab"
          className={styles.iconButton}
          aria-selected={tab === 'groups'}
          onClick={() => setTab('groups')}
        >
          Groups
        </button>
        <span className={styles.grow} />
        {tab === 'groups' && edits && (
          <button
            type="button"
            className={styles.iconButton}
            aria-label="New group"
            title="New group"
            onClick={() => setNaming({ id: uuidv7(), group: { parent_id: null, name: '' } })}
          >
            <SymbolIcon name="create_new_folder" />
          </button>
        )}
        <button
          type="button"
          className={styles.iconButton}
          aria-label="Hide shapes panel"
          title="Collapse"
          onClick={() => setOpen(false)}
        >
          <SymbolIcon name="chevron_right" />
        </button>
      </div>
      <div className={styles.panelBody} role="tabpanel">
        {tab === 'view' ? (
          inView.length === 0 ? (
            <p className={styles.muted}>No shapes in view.</p>
          ) : (
            <ul className={styles.list}>{inView.map((s) => shapeItem(s, 0, false))}</ul>
          )
        ) : tree.groups.length === 0 && tree.shapes.length === 0 ? (
          <p className={styles.muted}>No shapes yet.</p>
        ) : (
          <ul
            className={`${styles.list} ${dropTarget === '' ? styles.dropTarget : ''}`}
            {...dropProps(null)}
          >
            {tree.groups.flatMap((n) => groupItems(n, 0))}
            {tree.shapes.map((s) => shapeItem(s, 0, true))}
          </ul>
        )}
      </div>
      {naming && edits && (
        <GroupNameDialog
          initial={naming.group.name}
          isNew={!view.groups.some((g) => g.id === naming.id)}
          onConfirm={(name) => {
            edits.putGroup(naming.id, { ...naming.group, name });
            setNaming(null);
          }}
          onCancel={() => setNaming(null)}
        />
      )}
      {deleting && edits && (
        <ConfirmDialog
          title="Delete group"
          message={
            <SectionText>
              Delete the group {deleting.name}? Its shapes and groups move to the group above it.
            </SectionText>
          }
          confirmLabel="Delete group"
          onConfirm={async () => {
            edits.deleteGroup(deleting.id);
            setDeleting(null);
          }}
          onCancel={() => setDeleting(null)}
        />
      )}
      <button
        type="button"
        className={styles.resizer}
        aria-label="Resize shapes panel"
        title="Drag or use the arrow keys to resize; double-click for the default size"
        {...resize.handle}
      />
    </aside>
  );
}

function GroupNameDialog({
  initial,
  isNew,
  onConfirm,
  onCancel,
}: {
  initial: string;
  isNew: boolean;
  onConfirm: (name: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initial);
  return (
    <ConfirmDialog
      title={isNew ? 'New group' : 'Rename group'}
      confirmLabel={isNew ? 'Create group' : 'Rename'}
      onCancel={onCancel}
      onConfirm={async () => {
        const trimmed = name.trim();
        if (!trimmed) throw new Error('A name is required.');
        onConfirm(trimmed);
      }}
      message={
        <FieldRow id="sketch-group-name" label="Name" marked>
          <input
            id="sketch-group-name"
            className="grow"
            name="name"
            autoComplete="off"
            autoFocus
            required
            maxLength={maxSketchGroupNameLength}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </FieldRow>
      }
    />
  );
}

// What the map leaves free beside the panel, as its CSS max-width and
// max-height say (100% less 4rem and 4.5rem).
function freeSize(panel: HTMLElement): PanelSize {
  const frame = panel.offsetParent;
  const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  if (!(frame instanceof HTMLElement)) return { width: Infinity, height: Infinity };
  return { width: frame.clientWidth - 4 * rem, height: frame.clientHeight - 4.5 * rem };
}

const shownSize = (panel: HTMLElement): PanelSize => {
  const r = panel.getBoundingClientRect();
  return { width: r.width, height: r.height };
};

// The bottom-left corner's handle. A drag is kept here and stored once it
// ends, so localStorage is not written on every move.
function usePanelResize(panel: RefObject<HTMLElement | null>) {
  const [stored, setStored] = usePanelSize();
  const [dragged, setDragged] = useState<PanelSize | null>(null);
  const drag = useRef<{
    x: number;
    y: number;
    start: PanelSize;
    max: PanelSize;
    last: PanelSize;
  } | null>(null);

  const end = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    e.currentTarget.releasePointerCapture(e.pointerId);
    setStored(d.last);
    setDragged(null);
  };

  const handle = {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      const p = panel.current;
      if (!p || e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      const start = shownSize(p);
      drag.current = { x: e.clientX, y: e.clientY, start, max: freeSize(p), last: start };
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const d = drag.current;
      if (!d) return;
      d.last = resizePanel(d.start, e.clientX - d.x, e.clientY - d.y, d.max);
      setDragged(d.last);
    },
    onPointerUp: end,
    onPointerCancel: end,
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      const p = panel.current;
      const step = e.shiftKey ? 64 : 16;
      const move: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      };
      const delta = move[e.key];
      if (!p || !delta) return;
      e.preventDefault();
      setStored(resizePanel(shownSize(p), delta[0], delta[1], freeSize(p)));
    },
    onDoubleClick: () => setStored(null),
  };

  return { size: dragged ?? stored, handle };
}
