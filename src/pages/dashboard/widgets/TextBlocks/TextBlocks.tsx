import { type FormEvent, useId, useState } from 'react';
import { useReadOnly } from '@/api/connectivity';
import {
  maxTextBlockNameLength,
  maxTextBlockTextLength,
  type TextBlock,
  type TextBlockInput,
  textBlocksApi,
  useTextBlocks,
} from '@/api/textBlocks';
import ConfirmDialog from '@/components/ConfirmDialog';
import {
  FieldRow,
  FormActions,
  FormError,
  Section,
  SectionHeading,
  SectionText,
  WidgetForm,
} from '@/components/form';
import { DeleteIcon, EditIcon, HistoryIcon } from '@/components/icons';
import Spinner from '@/components/Spinner';
import { useWidgetWindows } from '@/components/widgetWindow/widgetWindowContext';
import { useCatalogs } from '@/data/catalogContext';
import styles from '../shared/CatalogManager.module.scss';
import { formatTime } from '../shared/logbookEntries';

const emptyDraft: TextBlockInput = { name: '', text: '', logbook_type_id: null };

const byName = (a: TextBlock, b: TextBlock) => a.name.localeCompare(b.name);

// The texts /block offers in the logbook's entry field, each optionally with
// the logbook type it selects. A block's text is too long for a table cell,
// so one form above the table creates and edits.
function TextBlocksWidget() {
  const { openWidget } = useWidgetWindows();
  const resource = useTextBlocks();
  const blocks = (resource.data ?? []).toSorted(byName);
  const types = useCatalogs().logbookTypes.items;
  const typeName = new Map(types.map((t) => [t.id, t.name]));
  const readOnly = useReadOnly();
  const [editing, setEditing] = useState<TextBlock | null>(null);
  const [deleting, setDeleting] = useState<TextBlock | null>(null);

  // Sends only the changed fields of an edit.
  const save = async (draft: TextBlockInput) => {
    if (editing) {
      const input: Partial<TextBlockInput> = {};
      if (draft.name !== editing.name) input.name = draft.name;
      if (draft.text !== editing.text) input.text = draft.text;
      if (draft.logbook_type_id !== editing.logbook_type_id) {
        input.logbook_type_id = draft.logbook_type_id;
      }
      if (Object.keys(input).length > 0) await textBlocksApi.patch(editing.id, input);
      setEditing(null);
    } else {
      await textBlocksApi.create(draft);
    }
    await resource.reload();
  };

  return (
    <div>
      <SectionHeading>Text blocks</SectionHeading>
      {!readOnly && (
        <BlockForm
          // A new key starts the form over with the block's values.
          key={editing?.id ?? 'new'}
          initial={editing ?? emptyDraft}
          editing={editing !== null}
          types={types}
          save={save}
          onCancel={() => setEditing(null)}
        />
      )}
      {resource.data === undefined && resource.error === null ? (
        <Spinner compact />
      ) : (
        <div className={`${styles.tableWrap} mt`}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Name</th>
                <th>Type</th>
                <th>Text</th>
                <th>Changed</th>
                <th>
                  <span className={styles.hidden}>Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {blocks.length === 0 && (
                <tr>
                  <td colSpan={5} className="muted">
                    No text blocks yet.
                  </td>
                </tr>
              )}
              {blocks.map((b) => (
                <tr key={b.id} className={editing?.id === b.id ? styles.highlight : undefined}>
                  <td>{b.name}</td>
                  <td className="muted">
                    {b.logbook_type_id === null
                      ? ''
                      : (typeName.get(b.logbook_type_id) ?? '(deleted)')}
                  </td>
                  <td className={styles.description} title={b.text}>
                    <span>{b.text}</span>
                  </td>
                  <td className={styles.meta}>
                    {formatTime(b.updated_at)} · {b.updated_by}
                  </td>
                  <td className={styles.actions}>
                    <span className={styles.actionRow}>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Edit ${b.name}`}
                        title="Edit"
                        disabled={readOnly}
                        onClick={() => setEditing(b)}
                      >
                        <EditIcon />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`History of ${b.name}`}
                        title="History"
                        onClick={() =>
                          openWidget('AuditLog', { entityType: 'text_blocks', entityId: b.id })
                        }
                      >
                        <HistoryIcon />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Delete ${b.name}`}
                        title="Delete"
                        disabled={readOnly}
                        onClick={() => setDeleting(b)}
                      >
                        <DeleteIcon />
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <FormError error={resource.error} onClose={() => void resource.reload()} />
      {deleting && (
        <ConfirmDialog
          title="Delete text block"
          message={
            <>
              <SectionText>Delete the text block “{deleting.name}”?</SectionText>
              <SectionText>Entries written from it keep their text.</SectionText>
            </>
          }
          confirmLabel="Delete"
          onConfirm={async () => {
            await textBlocksApi.remove(deleting.id);
            if (editing?.id === deleting.id) setEditing(null);
            setDeleting(null);
            await resource.reload();
          }}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

type FormProps = {
  initial: TextBlockInput;
  editing: boolean;
  types: readonly { id: string; name: string }[];
  save: (draft: TextBlockInput) => Promise<void>;
  onCancel: () => void;
};

// Creating keeps the chosen type for the next block.
function BlockForm({ initial, editing, types, save, onCancel }: FormProps) {
  const [name, setName] = useState(initial.name);
  const [text, setText] = useState(initial.text);
  const [type, setType] = useState(initial.logbook_type_id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();

  // A type deleted meanwhile is kept, named as such, until changed.
  const typeKnown = type === '' || types.some((t) => t.id === type);
  const canSubmit = name.trim() !== '' && text.trim() !== '';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !canSubmit) return;
    setBusy(true);
    try {
      await save({ name: name.trim(), text, logbook_type_id: type === '' ? null : type });
      if (!editing) {
        setName('');
        setText('');
      }
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <WidgetForm onSubmit={(e) => void submit(e)}>
      <Section legend={editing ? `Edit “${initial.name}”` : 'New text block'}>
        <FieldRow id={`${id}-name`} label="Name" marked>
          <input
            id={`${id}-name`}
            className="grow"
            value={name}
            maxLength={maxTextBlockNameLength}
            onChange={(e) => setName(e.target.value)}
            autoComplete="off"
            required
          />
        </FieldRow>
        <FieldRow id={`${id}-type`} label="Logbook type">
          <select
            id={`${id}-type`}
            className="grow"
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            <option value="">(Keep the entry's type)</option>
            {!typeKnown && <option value={type}>(deleted)</option>}
            {types.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </FieldRow>
        <FieldRow id={`${id}-text`} label="Text" marked>
          <textarea
            id={`${id}-text`}
            className="grow"
            value={text}
            rows={4}
            maxLength={maxTextBlockTextLength}
            onChange={(e) => setText(e.target.value)}
            required
          />
        </FieldRow>
      </Section>
      <FormActions
        submitLabel={editing ? 'Save' : 'Create'}
        busy={busy}
        canSubmit={canSubmit}
        onDiscard={editing ? onCancel : undefined}
        discardLabel="Cancel"
      />
      <FormError error={error} onClose={() => setError(null)} />
    </WidgetForm>
  );
}

export default TextBlocksWidget;
