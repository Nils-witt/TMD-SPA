import { useState } from 'react';
import { type ProposedUnit, unitTypeName } from '@/api/aao';
import { useHasPermission } from '@/app/session';
import { FormError } from '@/components/form';
import ContextMenu from '@/components/menu/ContextMenu';
import MenuItem from '@/components/menu/MenuItem';
import { useContextMenu } from '@/components/menu/useContextMenu';
import { WarningIcon } from '@/components/icons';
import { useCatalogs } from '@/data/catalogContext';
import { useSelectedMission } from '@/data/selectedMissionContext';
import { useDashboard } from '@/pages/dashboard/dashboardContext';
import tableStyles from '../shared/CatalogManager.module.scss';
import { accuracyThreshold } from '../shared/accuracy';
import { formatDistance } from '../shared/distance';
import FmsBadge from '../shared/FmsBadge';
import UnitLogEntryItem from '../shared/UnitLogEntryItem';
import WidgetActionBar, { WidgetAction } from '../shared/WidgetActionBar';
import type { WidgetProps } from '../widgetOptions';
import { EmptyState, NoMission } from '../shared/WidgetStates';
import {
  type AssignedUnit,
  distanceAccuracyHint,
  distanceUnknown,
  outcomeText,
  type ProposalItemView,
  proposalHints,
  unitText,
  useProposedUnits,
} from './proposedUnits';
import styles from './ProposedUnits.module.scss';
import ReplaceDialog from './ReplaceDialog';

// The AAO's proposal for the selected mission: per rule item the nearest free
// units, substitutes after them, in one table; a double click (or Enter) on a
// row assigns its unit, Assign All Proposed all of them, and a row's context
// menu offers Assign and Replace, which picks another candidate in a dialog. A distance whose unit's position
// is less accurate than accuracy-threshold is marked. Clicking a unit selects
// it, which the Map focuses and centers on; clicking it again clears that.
function ProposedUnits({ options }: WidgetProps) {
  const { selectedUnitId, update } = useDashboard();
  const state = useProposedUnits(useSelectedMission());
  const thresholdM = accuracyThreshold(options);
  const { mission, status, items, assigning, results } = state;
  // Without missions.edit the widget only shows the proposal.
  const editor = useHasPermission('missions.edit');
  const { unitTypes } = useCatalogs();
  const busy = assigning.size > 0;

  const actions = (
    <WidgetActionBar label="Proposal actions">
      {editor && (
        <WidgetAction
          disabled={!state.canAssign || busy || state.proposed.length === 0}
          onClick={() => void state.assignAll()}
        >
          Assign All Proposed
        </WidgetAction>
      )}
      {editor && state.canAlarm && (
        <WidgetAction
          pressed={state.alarm}
          title="Alarm the units when they are assigned"
          onClick={() => state.setAlarm(!state.alarm)}
        >
          Alarm Units
        </WidgetAction>
      )}
      <WidgetAction
        disabled={mission === null || state.offline}
        onClick={() => void state.reload()}
      >
        Refresh
      </WidgetAction>
    </WidgetActionBar>
  );

  if (mission === null) {
    return (
      <>
        {actions}
        <NoMission className="mt" />
      </>
    );
  }
  if (state.offline) {
    return (
      <>
        {actions}
        <EmptyState>The proposal needs the live units and is not available offline.</EmptyState>
      </>
    );
  }

  return (
    <>
      {actions}
      {results && (
        <div className={styles.results} role="status">
          <ul>
            {results.list.map((r) => (
              <li key={r.unitId} className={r.outcome === 'failed' ? styles.failed : undefined}>
                <strong>{r.label}</strong>: {outcomeText(r, results.alarmed)}
              </li>
            ))}
          </ul>
          <button type="button" className="btn" onClick={state.clearResults}>
            Dismiss
          </button>
        </div>
      )}
      {state.loading ? null : status !== undefined && status !== 'ok' ? (
        <EmptyState>{proposalHints[status]}</EmptyState>
      ) : items.length === 0 ? (
        status === 'ok' && <EmptyState>The mission’s AAO rule needs no units.</EmptyState>
      ) : (
        <ProposalTable
          items={items}
          typeName={(id) => unitTypeName(unitTypes.byId, id)}
          editor={editor}
          thresholdM={thresholdM}
          canAssign={state.canAssign && !busy}
          assigning={assigning}
          onAssign={(u) => void state.assign([u])}
          onMore={state.loadMore}
          onReplace={state.replace}
          selectedUnitId={selectedUnitId}
          onSelect={(id) => update({ selectedUnitId: id === selectedUnitId ? null : id })}
        />
      )}
      <FormError error={state.error} onClose={state.clearError} />
    </>
  );
}

type TableProps = {
  items: ProposalItemView[];
  typeName: (id: string) => string;
  editor: boolean;
  thresholdM: number;
  canAssign: boolean;
  assigning: ReadonlySet<string>;
  onAssign: (u: ProposedUnit) => void;
  onMore: (item: ProposalItemView) => void;
  onReplace: (itemId: string, slot: string, unit: ProposedUnit | null) => void;
  selectedUnitId: string | null;
  onSelect: (unitId: string) => void;
};

// One row per unit of every item, in the items' order: the units already on
// the mission (disabled), the proposed ones and substitutes, and a row with
// only the type for each unit none fills (the API's missing, which excludes
// the proposal). A row's context menu opens ReplaceDialog to pick another
// candidate for it.
function ProposalTable({ items, typeName, onMore, onReplace, ...row }: TableProps) {
  const [replacing, setReplacing] = useState<{ itemId: string; slot: string } | null>(null);
  const rows = items.flatMap((item) => [
    ...item.assignedUnits.map((a) => ({ kind: 'assigned' as const, item, a })),
    ...item.slots.map((slot) => ({ kind: 'slot' as const, item, slot })),
  ]);
  if (rows.length === 0) return null;

  const open = replacing && items.find((it) => it.item_id === replacing.itemId);
  const openSlot = open && open.slots.find((s) => s.key === replacing.slot);
  const shown = new Set(
    items.flatMap((it) => [
      ...it.assignedUnits.map((a) => a.unit_id),
      ...it.slots.flatMap((s) => (s.unit ? [s.unit.unit_id] : [])),
    ]),
  );

  return (
    <div className={`${tableStyles.tableWrap} ${styles.selectable}`}>
      <table className={tableStyles.table}>
        <thead>
          <tr>
            <th>Type</th>
            <th>Unit</th>
            <th>Status</th>
            <th>Distance</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            if (r.kind === 'assigned') {
              return (
                <AssignedRow
                  key={`${r.item.item_id}-assigned-${r.a.unit_id}`}
                  a={r.a}
                  typeName={typeName}
                />
              );
            }
            const key = `${r.item.item_id}-${r.slot.key}`;
            const replace = () => setReplacing({ itemId: r.item.item_id, slot: r.slot.key });
            const undo = r.slot.replaced
              ? () => onReplace(r.item.item_id, r.slot.key, null)
              : undefined;
            return r.slot.unit === null ? (
              <MissingRow key={key} item={r.item} onReplace={replace} />
            ) : (
              <Row
                key={key}
                {...row}
                u={r.slot.unit}
                typeName={typeName}
                onReplace={replace}
                onUndo={undo}
              />
            );
          })}
        </tbody>
      </table>
      {open && openSlot && (
        <ReplaceDialog
          item={open}
          current={openSlot.unit}
          shown={shown}
          typeName={typeName}
          onMore={() => onMore(open)}
          onPick={(u) => {
            onReplace(open.item_id, openSlot.key, u);
            setReplacing(null);
          }}
          onCancel={() => setReplacing(null)}
        />
      )}
    </div>
  );
}

// A unit already on the mission that counts for the item: shown so the rule's
// rows stay put once assigned, but without selection or assigning; its
// context menu only logs an entry.
function AssignedRow({ a, typeName }: { a: AssignedUnit; typeName: (id: string) => string }) {
  const menu = useContextMenu();
  const { selectedId } = useDashboard();
  return (
    <tr
      className={styles.assignedRow}
      aria-disabled="true"
      title="Assigned to the mission"
      // Focusable so the context-menu key and Shift+F10 open the menu too.
      tabIndex={0}
      onContextMenu={menu.onContextMenu}
    >
      <td>
        <span className={styles.unit}>
          {a.unitType?.name ?? ''}
          {a.substituteFor && <span>instead of {typeName(a.substituteFor)}</span>}
        </span>
      </td>
      <td title={a.name}>{a.label}</td>
      <td>{a.status !== null && <FmsBadge code={a.status} />}</td>
      <td>
        Assigned
        {/* Portaled to the body; it sits here only to stay valid table markup. */}
        <ContextMenu at={menu.at} onClose={menu.close} label={a.label}>
          <UnitLogEntryItem unit={{ id: a.unit_id, label: a.label }} missionId={selectedId} />
        </ContextMenu>
      </td>
    </tr>
  );
}

// A unit of the rule that no available unit fills: only its type. Its
// context menu offers Pick Unit.
function MissingRow({ item, onReplace }: { item: ProposalItemView; onReplace: () => void }) {
  const menu = useContextMenu();
  const type = item.unit_type.name;
  return (
    <tr
      className={styles.missingRow}
      // Focusable so the context-menu key and Shift+F10 open the menu too.
      tabIndex={0}
      aria-label={`${type}: no unit available`}
      title="No unit available"
      onContextMenu={menu.onContextMenu}
    >
      <td>{type}</td>
      <td />
      <td />
      <td>
        {/* Portaled to the body; it sits here only to stay valid table markup. */}
        <ContextMenu at={menu.at} onClose={menu.close} label={type}>
          <MenuItem onClick={onReplace}>Pick Unit…</MenuItem>
        </ContextMenu>
      </td>
    </tr>
  );
}

type RowProps = Omit<TableProps, 'items' | 'onMore' | 'onReplace'> & {
  u: ProposedUnit;
  onReplace: () => void;
  // Set when the unit replaces the proposal's.
  onUndo?: () => void;
};

function Row({
  u,
  typeName,
  editor,
  thresholdM,
  canAssign,
  assigning,
  onAssign,
  onReplace,
  onUndo,
  selectedUnitId,
  onSelect,
}: RowProps) {
  const menu = useContextMenu();
  // The proposal's mission, even for a unit on another one.
  const { selectedId } = useDashboard();
  const selected = u.unit_id === selectedUnitId;
  return (
    <tr
      className={selected ? styles.selected : undefined}
      aria-selected={selected}
      title={editor ? 'Double-click or press Enter to assign' : undefined}
      // The second click of a double click leaves the selection.
      onClick={(e) => {
        if (e.detail < 2) onSelect(u.unit_id);
      }}
      onDoubleClick={() => {
        if (editor && canAssign) onAssign(u);
      }}
      // A double click selects no text.
      onMouseDown={(e) => {
        if (e.detail > 1) e.preventDefault();
      }}
      // Enter on the unit's button assigns instead of selecting.
      onKeyDown={(e) => {
        if (e.key !== 'Enter' || !editor) return;
        e.preventDefault();
        if (canAssign) onAssign(u);
      }}
      onContextMenu={menu.onContextMenu}
    >
      <td>
        <span className={styles.unit}>
          {u.unit_type.name}
          {u.substitute_for && (
            <span className="muted">instead of {typeName(u.substitute_for)}</span>
          )}
        </span>
      </td>
      <td>
        <span className={styles.unit}>
          {/* Reaches the row by keyboard; its click bubbles to the row. */}
          <button type="button" className={styles.select} title={u.name}>
            {unitText(u)}
          </button>
          {onUndo && <span className="muted">replaced</span>}
          {assigning.has(u.unit_id) && <span className="muted">Assigning…</span>}
        </span>
      </td>
      <td>{u.status !== null && <FmsBadge code={u.status} />}</td>
      <td className={u.distance_m === null ? 'muted' : undefined}>
        {u.distance_m === null ? distanceUnknown : formatDistance(u.distance_m)}
        <AccuracyHint u={u} thresholdM={thresholdM} />
        {/* Portaled to the body; it sits here only to stay valid table markup. */}
        <ContextMenu at={menu.at} onClose={menu.close} label={unitText(u)}>
          {editor && (
            <MenuItem disabled={!canAssign} onClick={() => onAssign(u)}>
              Assign
            </MenuItem>
          )}
          <MenuItem onClick={onReplace}>Replace…</MenuItem>
          {onUndo && <MenuItem onClick={onUndo}>Undo Replacement</MenuItem>}
          <UnitLogEntryItem unit={{ id: u.unit_id, label: unitText(u) }} missionId={selectedId} />
        </ContextMenu>
      </td>
    </tr>
  );
}

// Next to the distance: a warning with the accuracy when it is above the
// threshold, a muted ±? when it is unknown.
function AccuracyHint({ u, thresholdM }: { u: ProposedUnit; thresholdM: number }) {
  const hint = distanceAccuracyHint(u, thresholdM);
  if (hint === null) return null;
  return (
    <span
      className={styles.accuracy}
      data-accuracy={hint.state}
      role="img"
      aria-label={hint.text}
      title={hint.text}
    >
      {hint.state === 'inaccurate' && <WarningIcon />}
      {hint.label}
    </span>
  );
}

export default ProposedUnits;
