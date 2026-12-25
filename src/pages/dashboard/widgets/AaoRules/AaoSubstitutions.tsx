import { type FormEvent, useId, useState } from 'react';
import { type AaoSubstitution, aaoSubstitutionsApi, unitTypeName } from '@/api/aao';
import { useReadOnly } from '@/api/connectivity';
import ConfirmDialog from '@/components/ConfirmDialog';
import { FieldRow, FormActions, FormError, SectionText, WidgetForm } from '@/components/form';
import { DeleteIcon, EditIcon, HistoryIcon } from '@/components/icons';
import { useWidgetWindows } from '@/components/widgetWindow/widgetWindowContext';
import { useCatalogs } from '@/data/catalogContext';
import styles from '../shared/CatalogManager.module.scss';

type Draft = { unitType: string; substitute: string; priority: string };

const empty: Draft = { unitType: '', substitute: '', priority: '0' };

const validPriority = (p: string) => /^\d{1,4}$/.test(p.trim());

// The substitutions of one rule, or the global ones (ruleId null): which unit
// type stands in for a missing one, lower priorities tried first.
function AaoSubstitutions({ ruleId }: { ruleId: string | null }) {
  const { unitTypes, aaoSubstitutions } = useCatalogs();
  const { openWidget } = useWidgetWindows();
  const readOnly = useReadOnly();
  const id = useId();
  const [draft, setDraft] = useState<Draft>(empty);
  const [editing, setEditing] = useState<AaoSubstitution | null>(null);
  const [deleting, setDeleting] = useState<AaoSubstitution | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const types = unitTypes.items.toSorted((a, b) => a.name.localeCompare(b.name));
  const name = (typeId: string) => unitTypeName(unitTypes.byId, typeId);
  const rows = aaoSubstitutions.items
    .filter((s) => s.rule_id === ruleId)
    .toSorted(
      (a, b) =>
        name(a.unit_type_id).localeCompare(name(b.unit_type_id)) ||
        a.priority - b.priority ||
        name(a.substitute_id).localeCompare(name(b.substitute_id)),
    );
  const canSubmit =
    draft.unitType !== '' &&
    draft.substitute !== '' &&
    draft.unitType !== draft.substitute &&
    validPriority(draft.priority);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit || busy) return;
    const input = {
      rule_id: ruleId,
      unit_type_id: draft.unitType,
      substitute_id: draft.substitute,
      priority: Number(draft.priority.trim()),
    };
    setBusy(true);
    try {
      if (editing) await aaoSubstitutionsApi.replace(editing.id, input);
      else await aaoSubstitutionsApi.create(input);
      await aaoSubstitutions.reload();
      setDraft(empty);
      setEditing(null);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const typeOptions = (exclude: string) =>
    types
      .filter((t) => t.id !== exclude)
      .map((t) => (
        <option key={t.id} value={t.id}>
          {t.name} ({t.function_code})
        </option>
      ));

  return (
    <>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Unit type</th>
              <th>Substitute</th>
              <th>Priority</th>
              <th>
                <span className={styles.hidden}>Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={4} className="muted">
                  No substitutions.
                </td>
              </tr>
            )}
            {rows.map((s) => (
              <tr key={s.id} className={editing?.id === s.id ? styles.highlight : undefined}>
                <td>{name(s.unit_type_id)}</td>
                <td>{name(s.substitute_id)}</td>
                <td>{s.priority}</td>
                <td className={styles.actions}>
                  <div className={styles.actionRow}>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Edit ${name(s.substitute_id)} for ${name(s.unit_type_id)}`}
                      title="Edit"
                      disabled={readOnly}
                      onClick={() => {
                        setEditing(s);
                        setDraft({
                          unitType: s.unit_type_id,
                          substitute: s.substitute_id,
                          priority: String(s.priority),
                        });
                      }}
                    >
                      <EditIcon />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`History of ${name(s.substitute_id)} for ${name(s.unit_type_id)}`}
                      title="History"
                      onClick={() =>
                        openWidget('AuditLog', { entityType: 'aao_substitutions', entityId: s.id })
                      }
                    >
                      <HistoryIcon />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Delete ${name(s.substitute_id)} for ${name(s.unit_type_id)}`}
                      title="Delete"
                      disabled={readOnly}
                      onClick={() => setDeleting(s)}
                    >
                      <DeleteIcon />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!readOnly && (
        <WidgetForm onSubmit={(e) => void submit(e)}>
          <FieldRow id={`${id}-type`} label="Unit type" marked>
            <select
              id={`${id}-type`}
              className="grow"
              value={draft.unitType}
              required
              onChange={(e) => setDraft({ ...draft, unitType: e.target.value })}
            >
              <option value="">Choose…</option>
              {typeOptions(draft.substitute)}
            </select>
          </FieldRow>
          <FieldRow id={`${id}-substitute`} label="Substitute" marked>
            <select
              id={`${id}-substitute`}
              className="grow"
              value={draft.substitute}
              required
              onChange={(e) => setDraft({ ...draft, substitute: e.target.value })}
            >
              <option value="">Choose…</option>
              {typeOptions(draft.unitType)}
            </select>
          </FieldRow>
          <FieldRow id={`${id}-priority`} label="Priority" marked>
            <input
              id={`${id}-priority`}
              type="number"
              inputMode="numeric"
              min={0}
              max={9999}
              step={1}
              value={draft.priority}
              required
              onChange={(e) => setDraft({ ...draft, priority: e.target.value })}
            />
          </FieldRow>
          <SectionText>
            <span className="muted">
              A substitute is proposed when no unit of the type is left, lower priorities first.
              Substitutes of a substitute are tried after it.
            </span>
          </SectionText>
          <FormActions
            submitLabel={editing ? 'Save substitution' : 'Add substitution'}
            busy={busy}
            canSubmit={canSubmit}
            onDiscard={
              editing
                ? () => {
                    setEditing(null);
                    setDraft(empty);
                  }
                : undefined
            }
            discardLabel="Cancel"
          />
          <FormError error={error} onClose={() => setError(null)} />
        </WidgetForm>
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete substitution"
          message={
            <SectionText>
              Stop proposing {name(deleting.substitute_id)} for {name(deleting.unit_type_id)}?
            </SectionText>
          }
          confirmLabel="Delete"
          onConfirm={async () => {
            try {
              await aaoSubstitutionsApi.remove(deleting.id);
              await aaoSubstitutions.reload();
            } catch (err) {
              setError((err as Error).message);
            }
            setDeleting(null);
          }}
          onCancel={() => setDeleting(null)}
        />
      )}
    </>
  );
}

export default AaoSubstitutions;
