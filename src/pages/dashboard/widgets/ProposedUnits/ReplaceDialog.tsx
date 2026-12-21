import { useEffect, useId, useRef } from 'react';
import type { ProposedUnit } from '@/api/aao';
import Spinner from '@/components/Spinner';
import tableStyles from '../shared/CatalogManager.module.scss';
import { formatDistance } from '../shared/distance';
import FmsBadge from '../shared/FmsBadge';
import { distanceUnknown, type ProposalItemView, unitText } from './proposedUnits';
import styles from './ReplaceDialog.module.scss';

type Props = {
  item: ProposalItemView;
  // The unit the row holds; null for a row no unit fills.
  current: ProposedUnit | null;
  // Units shown elsewhere in the proposal, which are not offered.
  shown: ReadonlySet<string>;
  typeName: (id: string) => string;
  onMore: () => void;
  onPick: (u: ProposedUnit) => void;
  onCancel: () => void;
};

// Opens when mounted and loads the item's further candidates (the API's,
// nearest first) unless they are loaded; a click or Enter on one picks it,
// Escape and the backdrop close it.
function ReplaceDialog({ item, current, shown, typeName, onMore, onPick, onCancel }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const candidates = item.extra.filter((u) => !shown.has(u.unit_id));
  const type = item.unit_type.name;

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  // The first page, once.
  const loadOnOpen = useRef(item.extra.length === 0 && item.remaining > 0);
  useEffect(() => {
    if (loadOnOpen.current) onMore();
    loadOnOpen.current = false;
  }, [onMore]);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={`${id}-title`}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <h2 id={`${id}-title`}>
        {current ? `Replace ${unitText(current)}` : `Pick a unit for ${type}`}
      </h2>
      <div className={styles.list}>
        {candidates.length > 0 ? (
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
              {candidates.map((u) => (
                <tr
                  key={u.unit_id}
                  className={styles.candidate}
                  tabIndex={0}
                  onClick={() => onPick(u)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' && e.key !== ' ') return;
                    e.preventDefault();
                    onPick(u);
                  }}
                >
                  <td>
                    {u.unit_type.name}
                    {u.substitute_for && (
                      <span className="muted"> instead of {typeName(u.substitute_for)}</span>
                    )}
                  </td>
                  <td title={u.name}>{unitText(u)}</td>
                  <td>{u.status !== null && <FmsBadge code={u.status} />}</td>
                  <td className={u.distance_m === null ? 'muted' : undefined}>
                    {u.distance_m === null ? distanceUnknown : formatDistance(u.distance_m)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : item.loadingMore ? (
          <Spinner compact />
        ) : (
          <p className="muted">No further {type} is available.</p>
        )}
      </div>
      <div className={styles.actions}>
        {item.remaining > 0 && (
          <button type="button" className="btn" disabled={item.loadingMore} onClick={onMore}>
            {item.loadingMore ? 'Loading…' : `Load More (${item.remaining})`}
          </button>
        )}
        <button type="button" className="btn" onClick={onCancel} autoFocus>
          Cancel
        </button>
      </div>
    </dialog>
  );
}

export default ReplaceDialog;
