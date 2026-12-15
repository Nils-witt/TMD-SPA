import { type ProposedUnit, unitTypeName } from '@/api/aao';
import { useHasPermission } from '@/app/session';
import { FormError } from '@/components/form';
import { useCatalogs } from '@/data/catalogContext';
import { useSelectedMission } from '@/data/selectedMissionContext';
import tableStyles from '../shared/CatalogManager.module.scss';
import { formatDistance } from '../shared/distance';
import FmsBadge from '../shared/FmsBadge';
import WidgetActionBar, { WidgetAction } from '../shared/WidgetActionBar';
import { EmptyState, NoMission } from '../shared/WidgetStates';
import {
  distanceUnknown,
  outcomeText,
  type ProposalItemView,
  proposalHints,
  unitText,
  useProposedUnits,
} from './proposedUnits';
import styles from './ProposedUnits.module.scss';

// The AAO's proposal for the selected mission: per rule item the nearest free
// units, substitutes after them, and Assign for one or all of them.
function ProposedUnits() {
  const state = useProposedUnits(useSelectedMission());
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
      {editor && state.canAlarm && (
        <label className={styles.alarm}>
          <input
            type="checkbox"
            checked={state.alarm}
            onChange={(e) => state.setAlarm(e.target.checked)}
          />
          Alarm units
        </label>
      )}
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
        items.map((it) => (
          <Item
            key={it.item_id}
            item={it}
            typeName={(id) => unitTypeName(unitTypes.byId, id)}
            editor={editor}
            canAssign={state.canAssign && !busy}
            assigning={assigning}
            onAssign={(u) => void state.assign([u])}
            onMore={() => state.loadMore(it)}
          />
        ))
      )}
      <FormError error={state.error} onClose={state.clearError} />
    </>
  );
}

type ItemProps = {
  item: ProposalItemView;
  typeName: (id: string) => string;
  editor: boolean;
  canAssign: boolean;
  assigning: ReadonlySet<string>;
  onAssign: (u: ProposedUnit) => void;
  onMore: () => void;
};

function Item({ item, typeName, editor, canAssign, assigning, onAssign, onMore }: ItemProps) {
  const type = item.unit_type.name;
  const rows = [...item.proposed, ...item.substitutes, ...item.extra];
  const shortfall = item.missing - item.proposed.length - item.substitutes.length;
  return (
    <section className={styles.item} aria-label={type}>
      <h4 className={styles.heading}>
        {type}{' '}
        <span className={item.missing > 0 ? styles.missing : 'muted'}>
          {item.assigned} / {item.required} assigned
          {item.missing > 0 && `, ${item.missing} missing`}
        </span>
      </h4>
      {rows.length > 0 && (
        <div className={tableStyles.tableWrap}>
          <table className={tableStyles.table}>
            <thead>
              <tr>
                <th>Unit</th>
                <th>Status</th>
                <th>Distance</th>
                {editor && <th aria-label="Actions" />}
              </tr>
            </thead>
            <tbody>
              {rows.map((u, i) => (
                <tr
                  key={u.unit_id}
                  className={
                    i >= item.proposed.length + item.substitutes.length
                      ? tableStyles.dimmed
                      : undefined
                  }
                >
                  <td>
                    <span className={styles.unit}>
                      <span title={u.name}>{unitText(u)}</span>
                      {u.substitute_for && (
                        <span className="muted">instead of {typeName(u.substitute_for)}</span>
                      )}
                    </span>
                  </td>
                  <td>{u.status !== null && <FmsBadge code={u.status} />}</td>
                  <td className={u.distance_m === null ? 'muted' : undefined}>
                    {u.distance_m === null ? distanceUnknown : formatDistance(u.distance_m)}
                  </td>
                  {editor && (
                    <td className={tableStyles.actions}>
                      <button
                        type="button"
                        className="btn"
                        disabled={!canAssign}
                        onClick={() => onAssign(u)}
                      >
                        {assigning.has(u.unit_id) ? 'Assigning…' : 'Assign'}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {shortfall > 0 && (
        <p className={styles.shortfall}>
          No unit found for {shortfall} of the {item.missing} missing.
        </p>
      )}
      {item.remaining > 0 && (
        <button type="button" className="btn" disabled={item.loadingMore} onClick={onMore}>
          {item.loadingMore ? 'Loading…' : `More (${item.remaining})`}
        </button>
      )}
    </section>
  );
}

export default ProposedUnits;
