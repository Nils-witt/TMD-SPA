import { type FormEvent, useId, useMemo, useState } from 'react';
import { type UnitType, type UnitTypeInput, unitTypesApi } from '@/api/aao';
import { useReadOnly } from '@/api/connectivity';
import { type Unit, unitFunctions, unitLabel, useUnits } from '@/api/units';
import ConfirmDialog from '@/components/ConfirmDialog';
import {
  FieldRow,
  FormActions,
  FormError,
  Section,
  SectionHeading,
  SectionText,
  sectionStack,
  WidgetForm,
} from '@/components/form';
import { DeleteIcon, EditIcon, HistoryIcon } from '@/components/icons';
import Spinner from '@/components/Spinner';
import { useWidgetWindows } from '@/components/widgetWindow/widgetWindowContext';
import { useCatalogs } from '@/data/catalogContext';
import styles from '../shared/CatalogManager.module.scss';
import { formatTime } from '../shared/logbookEntries';

type Draft = { name: string; description: string; function_code: string };

const empty: Draft = { name: '', description: '', function_code: '' };

const byName = (a: UnitType, b: UnitType) => a.name.localeCompare(b.name);

// The units of the session's scope by function code, to show what a type
// (or a code being typed) matches: a unit has the type whose code equals its
// own exactly.
function useUnitsByCode() {
  const { data } = useUnits();
  return useMemo(() => {
    const m = new Map<string, Unit[]>();
    for (const u of data?.units ?? []) {
      if (!u.function) continue;
      const list = m.get(u.function);
      if (list) list.push(u);
      else m.set(u.function, [u]);
    }
    return m;
  }, [data]);
}

const unitsText = (units: Unit[] | undefined) =>
  units && units.length > 0
    ? `${units.length} unit${units.length === 1 ? '' : 's'}: ${units.map(unitLabel).join(', ')}`
    : 'No unit of the scope has it now.';

// The AAO's unit types: what a rule asks for, each named after a function
// code of the tactical names (e.g. RTW for 83).
function UnitTypesWidget() {
  const { unitTypes } = useCatalogs();
  const byCode = useUnitsByCode();
  const { openWidget } = useWidgetWindows();
  const readOnly = useReadOnly();
  const [draft, setDraft] = useState<Draft>(empty);
  const [editing, setEditing] = useState<UnitType | null>(null);
  const [deleting, setDeleting] = useState<UnitType | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();

  const rows = unitTypes.items.toSorted(byName);
  const typedCodes = new Set(unitTypes.items.map((t) => t.function_code));
  const codes = unitFunctions(byCode.keys());
  const unnamed = codes.filter((c) => !typedCodes.has(c));
  const code = draft.function_code.trim();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const input: UnitTypeInput = {
      name: draft.name.trim(),
      description: draft.description.trim(),
      function_code: code,
    };
    setBusy(true);
    try {
      if (editing) await unitTypesApi.patch(editing.id, input);
      else await unitTypesApi.create(input);
      await unitTypes.reload();
      setDraft(empty);
      setEditing(null);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const edit = (t: UnitType) => {
    setEditing(t);
    setDraft({ name: t.name, description: t.description, function_code: t.function_code });
  };

  const cancel = () => {
    setEditing(null);
    setDraft(empty);
    setError(null);
  };

  return (
    <div className={sectionStack}>
      <SectionText>
        <span className="muted">
          The unit types AAO rules ask for. A unit has the type whose function code equals the
          function code of its tactical name (“83” in “12/83-1”).
        </span>
      </SectionText>
      {!readOnly && (
        <WidgetForm onSubmit={(e) => void submit(e)}>
          <Section legend={editing ? `Edit ${editing.name}` : 'New unit type'}>
            <FieldRow id={`${id}-name`} label="Name" marked>
              <input
                id={`${id}-name`}
                className="grow"
                value={draft.name}
                maxLength={200}
                autoComplete="off"
                required
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
            </FieldRow>
            <FieldRow id={`${id}-code`} label="Function code" marked>
              <input
                id={`${id}-code`}
                className="grow"
                list={`${id}-codes`}
                value={draft.function_code}
                maxLength={200}
                autoComplete="off"
                required
                onChange={(e) => setDraft({ ...draft, function_code: e.target.value })}
              />
              <datalist id={`${id}-codes`}>
                {codes.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </FieldRow>
            {code !== '' && (
              <SectionText>
                <span className="muted">{unitsText(byCode.get(code))}</span>
              </SectionText>
            )}
            <FieldRow id={`${id}-description`} label="Description">
              <textarea
                id={`${id}-description`}
                className="grow"
                rows={2}
                maxLength={2000}
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              />
            </FieldRow>
          </Section>
          <FormActions
            submitLabel={editing ? 'Save' : 'Create'}
            busy={busy}
            canSubmit={draft.name.trim() !== '' && code !== ''}
            onDiscard={editing || draft !== empty ? cancel : undefined}
            discardLabel={editing ? 'Cancel' : 'Discard'}
          />
          <FormError error={error} onClose={() => setError(null)} />
        </WidgetForm>
      )}
      <div>
        <SectionHeading>Unit types</SectionHeading>
        {unitTypes.loading ? (
          <Spinner compact />
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Code</th>
                  <th>Units</th>
                  <th>Description</th>
                  <th>Changed</th>
                  <th>
                    <span className={styles.hidden}>Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="muted">
                      No unit types yet.
                    </td>
                  </tr>
                )}
                {rows.map((t) => {
                  const units = byCode.get(t.function_code);
                  return (
                    <tr key={t.id}>
                      <td>{t.name}</td>
                      <td>{t.function_code}</td>
                      <td title={unitsText(units)}>{units?.length ?? 0}</td>
                      <td className={styles.description}>
                        <span className="muted" title={t.description || undefined}>
                          {t.description}
                        </span>
                      </td>
                      <td className={styles.meta}>
                        {formatTime(t.updated_at)} · {t.updated_by}
                      </td>
                      <td className={styles.actions}>
                        <div className={styles.actionRow}>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`Edit ${t.name}`}
                            title="Edit"
                            disabled={readOnly}
                            onClick={() => edit(t)}
                          >
                            <EditIcon />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`History of ${t.name}`}
                            title="History"
                            onClick={() =>
                              openWidget('AuditLog', { entityType: 'unit_types', entityId: t.id })
                            }
                          >
                            <HistoryIcon />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`Delete ${t.name}`}
                            title="Delete"
                            disabled={readOnly}
                            onClick={() => setDeleting(t)}
                          >
                            <DeleteIcon />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <FormError error={unitTypes.error} onClose={() => void unitTypes.reload()} />
      </div>
      {unnamed.length > 0 && (
        <Section legend="Function codes without a unit type">
          <SectionText>
            <span className="muted">
              Units with these codes are never proposed. Pick one to name it.
            </span>
          </SectionText>
          <div className="row wrap">
            {unnamed.map((c) => (
              <button
                key={c}
                type="button"
                className="btn"
                title={unitsText(byCode.get(c))}
                disabled={readOnly}
                onClick={() => {
                  setEditing(null);
                  setDraft({ ...empty, function_code: c });
                }}
              >
                {c}
              </button>
            ))}
          </div>
        </Section>
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete unit type"
          message={
            <>
              <SectionText>Delete the unit type “{deleting.name}”?</SectionText>
              <SectionText>
                The API refuses while a rule or substitution uses it. Missions keep the units
                assigned with it.
              </SectionText>
            </>
          }
          confirmLabel="Delete"
          onConfirm={async () => {
            try {
              await unitTypesApi.remove(deleting.id);
              await unitTypes.reload();
            } catch (err) {
              setError((err as Error).message);
            }
            setDeleting(null);
          }}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

export default UnitTypesWidget;
