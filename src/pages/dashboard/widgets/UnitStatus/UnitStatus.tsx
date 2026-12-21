import { useMemo } from 'react';
import Alert from '@/components/Alert';
import Spinner from '@/components/Spinner';
import ContextMenu from '@/components/menu/ContextMenu';
import { useContextMenu } from '@/components/menu/useContextMenu';
import {
  type UnitStatusChange,
  unitFunctions,
  unitLabel,
  useUnitStatusChanges,
  useUnits,
} from '@/api/units';
import { formatTime } from '../shared/logbookEntries';
import type { WidgetProps } from '../widgetOptions';
import WidgetActionBar, { WidgetAction } from '../shared/WidgetActionBar';
import FmsBadge from '../shared/FmsBadge';
import FilterToggle from '../shared/FilterToggle';
import { useUnitFunctionFilter } from '../shared/unitFunctionFilter';
import { useUnitScopeMatch } from '../shared/unitScopeFilter';
import UnitFunctionFilterSection from '../shared/UnitFunctionFilterSection';
import UnitLogEntryItem from '../shared/UnitLogEntryItem';
import { EmptyState } from '../shared/WidgetStates';
import tableStyles from '../shared/CatalogManager.module.scss';
import styles from './UnitStatus.module.scss';

// The latest FMS status changes of the units server's units, newest first.
// Requests (0, 5, 9) are listed as changes too, marked: the unit keeps the
// status it had.
// The API pushes them through the event stream, so the list follows them
// without polling. The changes do not name the unit's function, so the
// optional function filter takes it from the current units: the changes of a
// unit the units server no longer has are hidden while it is set.
function UnitStatus({ options }: WidgetProps) {
  const limit = Number(options.limit);
  const unitText = options.unitText as UnitText;
  const { data, error, reload } = useUnitStatusChanges(limit);
  const units = useUnits();
  const fns = useUnitFunctionFilter(options);
  const inScope = useUnitScopeMatch(options.currentScopeOnly === true);

  const functionOf = useMemo(
    () => new Map((units.data?.units ?? []).map((u) => [u.id, u.function])),
    [units.data],
  );
  const functions = useMemo(() => unitFunctions(functionOf.values()), [functionOf]);
  const changes = useMemo(
    () =>
      data?.changes.filter((c) => {
        if (!inScope(c.unit_id)) return false;
        if (fns.filter.size === 0) return true;
        const f = functionOf.get(c.unit_id);
        return f !== undefined && fns.filter.has(f);
      }),
    [data, fns.filter, functionOf, inScope],
  );

  const actions = (
    <WidgetActionBar label="Unit status actions">
      <WidgetAction onClick={() => void reload()}>Refresh</WidgetAction>
      <FilterToggle open={fns.showFilters} onToggle={fns.toggleFilters} />
    </WidgetActionBar>
  );

  if (!data) {
    return (
      <>
        {actions}
        {error === null ? <Spinner compact /> : <p className={styles.error}>{error}</p>}
      </>
    );
  }
  if (!data.enabled) {
    return (
      <>
        {actions}
        <EmptyState>No units server is configured.</EmptyState>
      </>
    );
  }

  return (
    <>
      {actions}
      {!data.connected && (
        <Alert severity="warning">
          The connection to the units server is lost; changes may be missing until it is back.
        </Alert>
      )}
      {error !== null && <p className={styles.error}>{error}</p>}
      {fns.showFilters && (
        <UnitFunctionFilterSection
          functions={functions}
          filter={fns.filter}
          onChange={fns.setFilter}
        />
      )}
      {!changes || changes.length === 0 ? (
        <EmptyState>
          {fns.activeFilters > 0 && data.changes.length > 0
            ? 'No matching status changes.'
            : 'No status changes yet.'}
        </EmptyState>
      ) : (
        <div className={tableStyles.tableWrap}>
          <table className={tableStyles.table}>
            <thead>
              <tr>
                <th>Time</th>
                <th>Unit</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {changes.map((c) => (
                <Change key={`${c.unit_id}/${c.at}/${c.to ?? ''}`} change={c} unitText={unitText} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

// Option unitText: the call sign (the name for a unit without one), the
// name, or both.
type UnitText = 'both' | 'label' | 'name';

function Change({ change: c, unitText }: { change: UnitStatusChange; unitText: UnitText }) {
  const label = unitLabel(c);
  const menu = useContextMenu();
  return (
    // Focusable so the context-menu key and Shift+F10 open the menu too.
    <tr tabIndex={0} onContextMenu={menu.onContextMenu}>
      <td className={styles.nowrap} title={`Received ${formatTime(c.received_at)}`}>
        {formatTime(c.at)}
      </td>
      <td>
        {unitText === 'name' ? (
          c.name || label
        ) : (
          <>
            {label}
            {unitText === 'both' && label !== c.name && (
              <span className={tableStyles.meta}> {c.name}</span>
            )}
          </>
        )}
      </td>
      <td>
        <span className={styles.transition}>
          {c.from !== null && (
            <>
              <FmsBadge code={c.from} />
              <span className="muted" aria-label="to">
                →
              </span>
            </>
          )}
          {c.to === null ? (
            <span className="muted">cleared</span>
          ) : (
            <span className={c.request ? styles.request : undefined}>
              <FmsBadge code={c.to} />
            </span>
          )}
          {c.request && (
            <span
              className={tableStyles.meta}
              title="A request: the unit's status stays as it was until it reports another one"
            ></span>
          )}
        </span>
        {/* Portaled to the body; it sits here only to stay valid table markup. */}
        <ContextMenu at={menu.at} onClose={menu.close} label={label}>
          <UnitLogEntryItem unit={{ id: c.unit_id, label }} />
        </ContextMenu>
      </td>
    </tr>
  );
}

export default UnitStatus;
