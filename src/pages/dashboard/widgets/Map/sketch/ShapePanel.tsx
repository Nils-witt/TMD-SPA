import type { Map as MapLibreMap } from 'maplibre-gl';
import { type DragEvent, useEffect, useMemo, useState } from 'react';
import {
  maxSketchGroupNameLength,
  type SketchGroupInput,
  type SketchShapeInput,
  uuidv7,
} from '@/api/sketches';
import ConfirmDialog from '@/components/ConfirmDialog';
import { FieldRow, SectionText } from '@/components/form';
import SymbolIcon from '@/components/symbols/SymbolIcon';
import { type BBox, bboxOf, bboxesIntersect, measure } from './geometry';
import {
  canMoveGroup,
  type GroupNode,
  type GroupRow,
  groupTree,
  type Hidden,
  isGroupHidden,
  isShapeHidden,
  type ShapeRow,
  type SketchView,
  toGroupInput,
  toShapeInput,
} from './model';
import styles from './Sketch.module.scss';

type Edits = {
  putShape: (id: string, shape: SketchShapeInput) => void;
  putGroup: (id: string, group: SketchGroupInput) => void;
  deleteGroup: (id: string) => void;
};

type Props = {
  map: MapLibreMap | null;
  view: SketchView;
  hidden: Hidden;
  onToggleHidden: (kind: 'shapes' | 'groups', id: string) => void;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  // Without it, the tree only shows and hides.
  edits: Edits | null;
};

type Tab = 'view' | 'groups';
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
  const inView = useMemo(
    () => (bounds ? view.shapes.filter((s) => bboxesIntersect(bboxOf(s.geometry), bounds)) : []),
    [view.shapes, bounds],
  );
  const [naming, setNaming] = useState<{ id: string; group: SketchGroupInput } | null>(null);
  const [deleting, setDeleting] = useState<GroupRow | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);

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
    edits
      ? {
          onDragOver: (e: DragEvent) => {
            if (!e.dataTransfer.types.includes(dragType)) return;
            e.preventDefault();
            setDropTarget(target ?? '');
          },
          onDragLeave: () => setDropTarget(null),
          onDrop: drop(target),
        }
      : {};
  const dragProps = (d: Dragged) =>
    edits
      ? {
          draggable: true,
          onDragStart: (e: DragEvent) => {
            e.dataTransfer.setData(dragType, JSON.stringify(d));
            e.dataTransfer.effectAllowed = 'move';
          },
        }
      : {};

  // Groups a shape or group may move into; a group not into itself or below.
  const targets = (d: Dragged) =>
    view.groups.filter((g) => d.kind === 'shape' || canMoveGroup(view.groups, d.id, g.id));

  const moveSelect = (d: Dragged, current: string | null, label: string) => (
    <select
      aria-label={`Move ${label} to group`}
      title="Move to group"
      value={current ?? ''}
      onChange={(e) => {
        const to = e.target.value || null;
        if (d.kind === 'shape') {
          const s = view.shapes.find((x) => x.id === d.id);
          if (s) moveShape(s, to);
        } else {
          const g = view.groups.find((x) => x.id === d.id);
          if (g) moveGroup(g, to);
        }
      }}
    >
      <option value="">No group</option>
      {targets(d)
        .filter((g) => g.id !== d.id)
        .map((g) => (
          <option key={g.id} value={g.id}>
            {g.name}
          </option>
        ))}
    </select>
  );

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
          onClick={() => onSelect(s.id === selectedId ? null : s.id)}
        >
          <span className={styles.dot} style={{ '--swatch': s.color } as React.CSSProperties} />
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
        {inTree && edits && moveSelect({ kind: 'shape', id: s.id }, s.group_id, s.name)}
        {eye('shapes', s.id, s.name, hidden.shapes.includes(s.id))}
      </li>
    );
  };

  const groupItems = (n: GroupNode, depth: number): React.ReactNode[] => {
    const g = n.group;
    const isHidden = isGroupHidden(hidden, view.groups, g.id);
    return [
      <li
        key={g.id}
        className={`${styles.item} ${isHidden ? styles.hidden : ''} ${dropTarget === g.id ? styles.dropTarget : ''}`}
        style={{ '--depth': depth } as React.CSSProperties}
        {...dragProps({ kind: 'group', id: g.id })}
        {...dropProps(g.id)}
      >
        <SymbolIcon name="folder" />
        <span className={`${styles.grow} ${styles.ellipsis}`} title={g.name}>
          {g.name}
        </span>
        {edits && (
          <>
            {moveSelect({ kind: 'group', id: g.id }, g.parent_id, g.name)}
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
    <aside className={styles.panel} aria-label="Shapes">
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
        {tab === 'groups' && edits && (
          <p className={styles.muted}>
            Drag a shape or group onto a group, or onto the list to take it out of its group.
          </p>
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
