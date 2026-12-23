import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { ApiError } from '@/api/client';
import { noChangesMessage, useReadOnly } from '@/api/connectivity';
import { loadSketchPending, saveSketchPending, type SketchPending } from '@/api/offlineStore';
import { scopeKey, useReplica, useTable } from '@/api/replica';
import {
  type SketchGroup,
  type SketchGroupInput,
  type SketchOp,
  type SketchShape,
  type SketchShapeInput,
  maxSketchOps,
  sketchesApi,
} from '@/api/sketches';
import { useCan } from '@/app/session';
import { useSelectedScope } from '@/data/selectedScope';
import { applyOps, createdInOps, pushOp, type SketchView } from './model';

const shapesKey = scopeKey('sketch_shapes');
const groupsKey = scopeKey('sketch_groups');

// The open change group per scope ('' for Default) and the direct writes on
// their way. Module state, so every map of the window shows the same; the
// change group is also kept in IndexedDB, so a reload or a crash keeps it.
type State = {
  pending: Map<string, SketchPending | null>;
  inflight: readonly SketchOp[];
};
let state: State = { pending: new Map(), inflight: [] };
const listeners = new Set<() => void>();
const loading = new Set<string>();

const update = (next: Partial<State>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function ensurePending(scope: string) {
  if (state.pending.has(scope) || loading.has(scope)) return;
  loading.add(scope);
  void loadSketchPending(scope).then((p) => {
    loading.delete(scope);
    if (state.pending.has(scope)) return;
    update({ pending: new Map(state.pending).set(scope, p ?? null) });
  });
}

function setPending(scope: string, p: SketchPending | null) {
  update({ pending: new Map(state.pending).set(scope, p) });
  void saveSketchPending(scope, p);
}

// Direct writes go one after another, so each If-Match names the row the
// write before it answered.
let chain: Promise<unknown> = Promise.resolve();
const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
  const p = chain.then(task);
  chain = p.catch(() => undefined);
  return p;
};

const noShapes: readonly SketchShape[] = [];
const noGroups: readonly SketchGroup[] = [];

export type Sketch = {
  // sketches.view; without it nothing is loaded.
  canView: boolean;
  // sketches.edit and online.
  canEdit: boolean;
  editHint: string | undefined;
  // The stored sketch; view adds the open change group and the writes on
  // their way.
  base: SketchView;
  view: SketchView;
  loading: boolean;
  loadError: string | null;
  // The open change group, null without one.
  group: SketchPending | null;
  startGroup: () => void;
  discardGroup: () => void;
  commitGroup: (description: string) => Promise<boolean>;
  putShape: (id: string, shape: SketchShapeInput) => void;
  deleteShape: (id: string) => void;
  putGroup: (id: string, group: SketchGroupInput) => void;
  deleteGroup: (id: string) => void;
  clear: () => void;
  error: string | null;
  dismissError: () => void;
  committing: boolean;
};

function describe(err: unknown): string {
  if (err instanceof ApiError && err.status === 412) {
    return 'Someone else changed this meanwhile; the map shows their version.';
  }
  return err instanceof Error ? err.message : String(err);
}

export function useSketch(): Sketch {
  const view = useCan('sketches.view');
  const edit = useCan('sketches.edit');
  const readOnly = useReadOnly();
  const replica = useReplica();
  const scope = useSelectedScope().scopeId ?? '';
  const shapes = useTable<SketchShape>(view.allowed ? shapesKey : null);
  const groups = useTable<SketchGroup>(view.allowed ? groupsKey : null);
  const { pending, inflight } = useSyncExternalStore(subscribe, () => state);
  const group = pending.get(scope) ?? null;
  const [error, setError] = useState<string | null>(null);
  const [committing, setCommitting] = useState(false);

  useEffect(() => {
    if (view.allowed) ensurePending(scope);
  }, [scope, view.allowed]);

  const base = useMemo<SketchView>(
    () => ({
      shapes: (view.allowed ? shapes.items : noShapes).toSorted((a, b) => a.id.localeCompare(b.id)),
      groups: view.allowed ? groups.items : noGroups,
    }),
    [view.allowed, shapes.items, groups.items],
  );
  const merged = useMemo(
    () => applyOps(applyOps(base, group?.ops ?? []), inflight),
    [base, group, inflight],
  );

  const resync = useCallback(
    () => Promise.all([replica.sync(shapesKey), replica.sync(groupsKey)]),
    [replica],
  );

  const send = useCallback(
    async (op: SketchOp) => {
      switch (op.op) {
        case 'put_shape': {
          const cur = replica.snapshot(shapesKey).byId.get(op.id) as SketchShape | undefined;
          replica.put(
            'sketch_shapes',
            await sketchesApi.putShape(op.id, op.shape, cur?.updated_at),
          );
          return;
        }
        case 'put_group': {
          const cur = replica.snapshot(groupsKey).byId.get(op.id) as SketchGroup | undefined;
          replica.put(
            'sketch_groups',
            await sketchesApi.putGroup(op.id, op.group, cur?.updated_at),
          );
          return;
        }
        case 'delete_shape':
          await ignoreGone(sketchesApi.deleteShape(op.id));
          replica.remove('sketch_shapes', op.id);
          return;
        case 'delete_group':
          await ignoreGone(sketchesApi.deleteGroup(op.id));
          replica.remove('sketch_groups', op.id);
          // Its shapes and subgroups moved to its parent.
          await resync();
          return;
      }
    },
    [replica, resync],
  );

  // Into the change group when one is open, else straight to the API, shown
  // at once until it answers.
  const apply = useCallback(
    (ops: SketchOp[]) => {
      if (ops.length === 0) return;
      if (group) {
        let next = group.ops;
        for (const op of ops) next = pushOp(next, op, createdInOps(base, op.id));
        setPending(scope, { ...group, ops: next });
        return;
      }
      update({ inflight: [...state.inflight, ...ops] });
      for (const op of ops) {
        void enqueue(() => send(op))
          .catch(async (err: unknown) => {
            setError(describe(err));
            await resync().catch(() => undefined);
          })
          .finally(() => update({ inflight: state.inflight.filter((o) => o !== op) }));
      }
    },
    [group, base, scope, send, resync],
  );

  const clear = useCallback(() => {
    if (group) {
      apply([
        ...merged.shapes.map((s): SketchOp => ({ op: 'delete_shape', id: s.id })),
        ...merged.groups.map((g): SketchOp => ({ op: 'delete_group', id: g.id })),
      ]);
      return;
    }
    const ops: SketchOp[] = [
      ...base.shapes.map((s): SketchOp => ({ op: 'delete_shape', id: s.id })),
      ...base.groups.map((g): SketchOp => ({ op: 'delete_group', id: g.id })),
    ];
    update({ inflight: [...state.inflight, ...ops] });
    void enqueue(async () => {
      await sketchesApi.clear();
      for (const s of base.shapes) replica.remove('sketch_shapes', s.id);
      for (const g of base.groups) replica.remove('sketch_groups', g.id);
    })
      .catch((err: unknown) => setError(describe(err)))
      .finally(() => update({ inflight: state.inflight.filter((o) => !ops.includes(o)) }));
  }, [group, merged, base, apply, replica]);

  const commitGroup = useCallback(
    async (description: string) => {
      if (!group) return true;
      if (group.ops.length > maxSketchOps) {
        setError(`A change group holds at most ${maxSketchOps} changes.`);
        return false;
      }
      setCommitting(true);
      try {
        if (group.ops.length > 0) {
          const answer = await enqueue(() => sketchesApi.commit(description.trim(), group.ops));
          replaceAll(replica, 'sketch_shapes', base.shapes, answer.sketch_shapes);
          replaceAll(replica, 'sketch_groups', base.groups, answer.sketch_groups);
        }
        setPending(scope, null);
        return true;
      } catch (err) {
        setError(describe(err));
        return false;
      } finally {
        setCommitting(false);
      }
    },
    [group, replica, base, scope],
  );

  const canEdit = edit.allowed && !readOnly;
  return {
    canView: view.allowed,
    canEdit,
    editHint: !edit.allowed ? edit.hint : readOnly ? noChangesMessage() : undefined,
    base,
    view: merged,
    loading: shapes.loading || groups.loading,
    loadError: shapes.error ?? groups.error,
    group,
    startGroup: useCallback(() => setPending(scope, { ops: [], startedAt: Date.now() }), [scope]),
    discardGroup: useCallback(() => setPending(scope, null), [scope]),
    commitGroup,
    putShape: useCallback(
      (id: string, shape: SketchShapeInput) => apply([{ op: 'put_shape', id, shape }]),
      [apply],
    ),
    deleteShape: useCallback((id: string) => apply([{ op: 'delete_shape', id }]), [apply]),
    putGroup: useCallback(
      (id: string, g: SketchGroupInput) => apply([{ op: 'put_group', id, group: g }]),
      [apply],
    ),
    deleteGroup: useCallback((id: string) => apply([{ op: 'delete_group', id }]), [apply]),
    clear,
    error,
    dismissError: useCallback(() => setError(null), []),
    committing,
  };
}

// A delete of what is gone already did its job.
const ignoreGone = (p: Promise<void>) =>
  p.catch((err: unknown) => {
    if (!(err instanceof ApiError && err.status === 404)) throw err;
  });

function replaceAll(
  replica: ReturnType<typeof useReplica>,
  table: 'sketch_shapes' | 'sketch_groups',
  old: readonly { id: string }[],
  rows: readonly { id: string }[],
) {
  const keep = new Set(rows.map((r) => r.id));
  for (const r of old) if (!keep.has(r.id)) replica.remove(table, r.id);
  for (const r of rows) replica.put(table, r);
}
