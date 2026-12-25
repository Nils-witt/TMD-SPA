import { type FormEvent, type ReactNode, useId, useState } from 'react';
import { useReadOnly } from '@/api/connectivity';
import type { AuditEntityType } from '@/api/audit';
import {
  type CatalogApi,
  type CatalogEntry,
  type CatalogInput,
  type ScopeType,
  scopeTypeLabels,
  scopeTypeOf,
  scopeTypes,
} from '@/api/catalogs';
import type { Collection } from '@/api/collection';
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
import { scopeIndent, scopeParentChoices, scopeTreeOrder } from '@/data/scopeTree';
import { formatTime } from './logbookEntries';
import styles from './CatalogManager.module.scss';

// For mission types, whose parent is their mission type group.
type Parents = { label: string; collection: Collection<CatalogEntry> };

type Props<T extends CatalogEntry> = {
  // Such as "logbook type".
  noun: string;
  heading: string;
  // Opens the entry's history in the audit log.
  entityType: AuditEntityType;
  collection: Collection<T>;
  api: CatalogApi<T>;
  // After "Delete the <noun> "<name>"?".
  deleteNote: string;
  parents?: Parents;
  // With a description per entry (mission types).
  describe?: boolean;
  // With the transport request flag per entry (mission types).
  transport?: boolean;
  // With the chat flag per entry (scopes).
  chat?: boolean;
  // With the type per entry, testing, training or production (scopes).
  scopeType?: boolean;
  // Entries nest below a parent of the same catalog (scopes' parent_id):
  // listed as a tree, with a Parent column.
  nested?: boolean;
  // Further buttons per entry, before History (mission types' AAO rule).
  rowActions?: (entry: T) => ReactNode;
};

const parentId = (t: CatalogEntry) =>
  'group_id' in t && typeof t.group_id === 'string' ? t.group_id : '';

const descriptionOf = (t: CatalogEntry) =>
  'description' in t && typeof t.description === 'string' ? t.description : '';

const transportOf = (t: CatalogEntry) => 'transport_request' in t && t.transport_request === true;

const chatOf = (t: CatalogEntry) => 'chat_enabled' in t && t.chat_enabled === true;

const nestedParentOf = (t: CatalogEntry) =>
  'parent_id' in t && typeof t.parent_id === 'string' ? t.parent_id : '';

// The entries one may be put below, indented in tree order ('' is the top
// level). The current parent stays offered even if it no longer qualifies.
function nestedParentOptions(all: readonly CatalogEntry[], moving?: CatalogEntry): ReactNode {
  const allowed = new Set(scopeParentChoices(all, moving).map((s) => s.id));
  const current = moving ? nestedParentOf(moving) : '';
  return (
    <>
      <option value="">(top level)</option>
      {scopeTreeOrder(all)
        .filter(({ scope }) => allowed.has(scope.id) || scope.id === current)
        .map(({ scope, depth }) => (
          <option key={scope.id} value={scope.id}>
            {scopeIndent(depth) + scope.name}
          </option>
        ))}
    </>
  );
}

const scopeTypeOptions = scopeTypes.map((t) => (
  <option key={t} value={t}>
    {scopeTypeLabels[t]}
  </option>
));

const byName = (a: CatalogEntry, b: CatalogEntry) => a.name.localeCompare(b.name);

// The collection is the shared one of useCatalogs(), so a reload after a write
// updates every widget that offers the entries. Deleted entries are not listed
// by the API, so they disappear here too.
function CatalogManager<T extends CatalogEntry>({
  noun,
  heading,
  entityType,
  collection,
  api,
  deleteNote,
  parents,
  describe = false,
  transport = false,
  chat = false,
  scopeType = false,
  nested = false,
  rowActions,
}: Props<T>) {
  const { openWidget } = useWidgetWindows();
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<T | null>(null);

  const parentName = (t: T) => {
    const id = parentId(t);
    return parents?.collection.byId.get(id)?.name ?? '';
  };
  // Grouped by parent, entries of a deleted parent last; nested ones as a tree.
  const rows: { entry: T; depth: number }[] = nested
    ? scopeTreeOrder(collection.items).map(({ scope, depth }) => ({ entry: scope, depth }))
    : collection.items
        .toSorted((a, b) => {
          if (parents) {
            const pa = parentName(a);
            const pb = parentName(b);
            if (pa !== pb) return pa === '' ? 1 : pb === '' ? -1 : pa.localeCompare(pb);
          }
          return byName(a, b);
        })
        .map((entry) => ({ entry, depth: 0 }));
  const columns =
    3 +
    (parents ? 1 : 0) +
    (nested ? 1 : 0) +
    (describe ? 1 : 0) +
    (transport ? 1 : 0) +
    (chat ? 1 : 0) +
    (scopeType ? 1 : 0);

  const write = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      setError(null);
      await collection.reload();
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    }
  };

  return (
    <div>
      <SectionHeading>{heading}</SectionHeading>
      <CreateEntry
        noun={noun}
        parents={parents}
        describe={describe}
        transport={transport}
        chat={chat}
        scopeType={scopeType}
        nestedIn={nested ? collection.items : undefined}
        create={async (input) => {
          await api.create(input);
          await collection.reload();
        }}
      />
      {collection.loading ? (
        <Spinner compact />
      ) : (
        <div className={`${styles.tableWrap} mt`}>
          <table className={styles.table}>
            <thead>
              <tr>
                {parents && <th>{parents.label}</th>}
                <th>Name</th>
                {nested && <th>Parent</th>}
                {describe && <th>Description</th>}
                {transport && <th title="Offered for UHS transport requests">Transport</th>}
                {chat && <th title="Messages can be sent in the scope">Chat</th>}
                {scopeType && <th>Type</th>}
                <th>Changed</th>
                <th>
                  <span className={styles.hidden}>Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={columns} className="muted">
                    No {noun}s yet.
                  </td>
                </tr>
              )}
              {rows.map(({ entry: t, depth }) => (
                <EntryRow
                  key={t.id}
                  entry={t}
                  depth={depth}
                  nestedIn={nested ? collection.items : undefined}
                  parents={parents}
                  describe={describe}
                  transport={transport}
                  chat={chat}
                  scopeType={scopeType}
                  parentName={parentName(t)}
                  save={(input) => write(() => api.patch(t.id, input))}
                  onDelete={() => setDeleting(t)}
                  onHistory={() => openWidget('AuditLog', { entityType, entityId: t.id })}
                  extraActions={rowActions?.(t)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <FormError error={error ?? collection.error} onClose={() => setError(null)} />
      {deleting && (
        <ConfirmDialog
          title={`Delete ${noun}`}
          message={
            <>
              <SectionText>
                Delete the {noun} “{deleting.name}”?
              </SectionText>
              {deleteNote && <SectionText>{deleteNote}</SectionText>}
            </>
          }
          confirmLabel="Delete"
          onConfirm={async () => {
            await api.remove(deleting.id);
            setDeleting(null);
            await collection.reload();
          }}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

// With parents the chosen parent stays selected for the next entry.
function CreateEntry({
  noun,
  parents,
  describe,
  transport,
  chat,
  scopeType,
  nestedIn,
  create,
}: {
  noun: string;
  parents?: Parents;
  describe: boolean;
  transport: boolean;
  chat: boolean;
  scopeType: boolean;
  // The entries a new one may nest below.
  nestedIn?: readonly CatalogEntry[];
  create: (input: CatalogInput) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [parent, setParent] = useState('');
  const [nestedParent, setNestedParent] = useState('');
  const [description, setDescription] = useState('');
  const [transportRequest, setTransportRequest] = useState(false);
  const [chatEnabled, setChatEnabled] = useState(false);
  const [type, setType] = useState<ScopeType>('production');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const readOnly = useReadOnly();
  // A sub scope takes its parent's type.
  const nestedParentEntry = nestedIn?.find((t) => t.id === nestedParent);
  const shownType = nestedParentEntry ? scopeTypeOf(nestedParentEntry) : type;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const input: CatalogInput = { name: name.trim() };
      if (parents) input.group_id = parent;
      if (describe) input.description = description.trim();
      if (transport) input.transport_request = transportRequest;
      if (chat) input.chat_enabled = chatEnabled;
      if (nestedParentEntry) input.parent_id = nestedParentEntry.id;
      else if (scopeType) input.type = type;
      await create(input);
      setName('');
      setDescription('');
      setTransportRequest(false);
      setChatEnabled(false);
      setType('production');
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // Offline nothing can be created.
  if (readOnly) return null;

  return (
    <WidgetForm onSubmit={(e) => void submit(e)}>
      <Section legend={`New ${noun}`}>
        {parents && (
          <FieldRow id={`${id}-parent`} label={parents.label} marked>
            <select
              id={`${id}-parent`}
              className="grow"
              value={parent}
              onChange={(e) => setParent(e.target.value)}
              required
            >
              <option value="">Choose…</option>
              {parents.collection.items.toSorted(byName).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </FieldRow>
        )}
        <FieldRow id={`${id}-name`} label="Name" marked>
          <input
            id={`${id}-name`}
            className="grow"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="off"
            required
          />
        </FieldRow>
        {nestedIn && (
          <FieldRow id={`${id}-nested-parent`} label="Parent">
            <select
              id={`${id}-nested-parent`}
              className="grow"
              value={nestedParent}
              onChange={(e) => setNestedParent(e.target.value)}
            >
              {nestedParentOptions(nestedIn)}
            </select>
          </FieldRow>
        )}
        {describe && (
          <FieldRow id={`${id}-description`} label="Description">
            <textarea
              id={`${id}-description`}
              className="grow"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </FieldRow>
        )}
        {transport && (
          <FieldRow id={`${id}-transport`} label="Transport">
            <label className="row">
              <input
                id={`${id}-transport`}
                type="checkbox"
                checked={transportRequest}
                onChange={(e) => setTransportRequest(e.target.checked)}
              />
              Offered for UHS transport requests
            </label>
          </FieldRow>
        )}
        {chat && (
          <FieldRow id={`${id}-chat`} label="Chat">
            <label className="row">
              <input
                id={`${id}-chat`}
                type="checkbox"
                checked={chatEnabled}
                onChange={(e) => setChatEnabled(e.target.checked)}
              />
              Chat enabled
            </label>
          </FieldRow>
        )}
        {scopeType && (
          <FieldRow id={`${id}-type`} label="Type">
            <select
              id={`${id}-type`}
              className="grow"
              value={shownType}
              onChange={(e) => setType(e.target.value as ScopeType)}
              disabled={nestedParentEntry !== undefined}
              title={nestedParentEntry ? 'A sub scope has the type of its parent' : undefined}
            >
              {scopeTypeOptions}
            </select>
          </FieldRow>
        )}
      </Section>
      <FormActions submitLabel="Create" busy={busy} canSubmit={name.trim() !== ''} />
      <FormError error={error} onClose={() => setError(null)} />
    </WidgetForm>
  );
}

type EntryRowProps = {
  entry: CatalogEntry;
  // Its level in a nested catalog, 0 at the top.
  depth: number;
  // The entries it may nest below (nested catalogs only).
  nestedIn?: readonly CatalogEntry[];
  parents?: Parents;
  describe: boolean;
  transport: boolean;
  chat: boolean;
  scopeType: boolean;
  parentName: string;
  // Sends only the changed fields; false keeps the row in edit mode.
  save: (input: Partial<CatalogInput>) => Promise<boolean>;
  onDelete: () => void;
  onHistory: () => void;
  extraActions?: ReactNode;
};

// While edited, the inputs belong to a form placed in the actions cell, as a
// form cannot wrap a table row.
function EntryRow({
  entry,
  depth,
  nestedIn,
  parents,
  describe,
  transport,
  chat,
  scopeType,
  parentName,
  save,
  onDelete,
  onHistory,
  extraActions,
}: EntryRowProps) {
  const [edit, setEdit] = useState<{
    name: string;
    parent: string;
    nestedParent: string;
    description: string;
    transport: boolean;
    chat: boolean;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const formId = useId();
  const readOnly = useReadOnly();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!edit || busy) return;
    const input: Partial<CatalogInput> = {};
    if (edit.name.trim() !== entry.name) input.name = edit.name.trim();
    if (parents && edit.parent !== parentId(entry)) input.group_id = edit.parent;
    if (nestedIn && edit.nestedParent !== nestedParentOf(entry)) {
      input.parent_id = edit.nestedParent || null;
    }
    if (describe && edit.description.trim() !== descriptionOf(entry)) {
      input.description = edit.description.trim();
    }
    if (transport && edit.transport !== transportOf(entry))
      input.transport_request = edit.transport;
    if (chat && edit.chat !== chatOf(entry)) input.chat_enabled = edit.chat;
    if (Object.keys(input).length === 0) {
      setEdit(null);
      return;
    }
    setBusy(true);
    const ok = await save(input);
    setBusy(false);
    if (ok) setEdit(null);
  };

  return (
    <tr>
      {parents && (
        <td>
          {edit ? (
            <select
              form={formId}
              aria-label={parents.label}
              value={edit.parent}
              onChange={(e) => setEdit({ ...edit, parent: e.target.value })}
              required
            >
              {parentName === '' && <option value={edit.parent}>(deleted)</option>}
              {parents.collection.items.toSorted(byName).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          ) : parentName === '' ? (
            <span className="muted">(deleted)</span>
          ) : (
            parentName
          )}
        </td>
      )}
      <td>
        {edit ? (
          <input
            form={formId}
            aria-label="Name"
            value={edit.name}
            onChange={(e) => setEdit({ ...edit, name: e.target.value })}
            autoComplete="off"
            required
          />
        ) : (
          <span style={depth > 0 ? { paddingLeft: `${depth * 1.25}rem` } : undefined}>
            {entry.name}
          </span>
        )}
      </td>
      {nestedIn && (
        <td>
          {edit ? (
            <select
              form={formId}
              aria-label="Parent"
              value={edit.nestedParent}
              onChange={(e) => setEdit({ ...edit, nestedParent: e.target.value })}
            >
              {nestedParentOptions(nestedIn, entry)}
            </select>
          ) : (
            (nestedIn.find((t) => t.id === nestedParentOf(entry))?.name ?? '')
          )}
        </td>
      )}
      {describe && (
        <td className={styles.description}>
          {edit ? (
            <input
              form={formId}
              aria-label="Description"
              value={edit.description}
              onChange={(e) => setEdit({ ...edit, description: e.target.value })}
              autoComplete="off"
            />
          ) : (
            <span className="muted" title={descriptionOf(entry) || undefined}>
              {descriptionOf(entry)}
            </span>
          )}
        </td>
      )}
      {transport && (
        <td>
          {edit ? (
            <input
              form={formId}
              type="checkbox"
              aria-label="Offered for UHS transport requests"
              checked={edit.transport}
              onChange={(e) => setEdit({ ...edit, transport: e.target.checked })}
            />
          ) : (
            transportOf(entry) && 'Yes'
          )}
        </td>
      )}
      {chat && (
        <td>
          {edit ? (
            <input
              form={formId}
              type="checkbox"
              aria-label="Chat enabled"
              checked={edit.chat}
              onChange={(e) => setEdit({ ...edit, chat: e.target.checked })}
            />
          ) : (
            chatOf(entry) && 'Enabled'
          )}
        </td>
      )}
      {/* The API fixes a scope's type on create, so it is not editable here. */}
      {scopeType && <td>{scopeTypeLabels[scopeTypeOf(entry)]}</td>}
      <td className={styles.meta}>
        {formatTime(entry.updated_at)} · {entry.updated_by}
      </td>
      <td className={styles.actions}>
        {edit ? (
          <form id={formId} onSubmit={(e) => void submit(e)} className={styles.actionRow}>
            <button type="submit" className="btn primary" disabled={busy}>
              Save
            </button>
            <button type="button" className="btn" onClick={() => setEdit(null)} disabled={busy}>
              Cancel
            </button>
          </form>
        ) : (
          <div className={styles.actionRow}>
            <button
              type="button"
              className="icon-btn"
              aria-label={`Edit ${entry.name}`}
              title="Edit"
              disabled={readOnly}
              onClick={() =>
                setEdit({
                  name: entry.name,
                  parent: parentId(entry),
                  nestedParent: nestedParentOf(entry),
                  description: descriptionOf(entry),
                  transport: transportOf(entry),
                  chat: chatOf(entry),
                })
              }
            >
              <EditIcon />
            </button>
            {extraActions}
            <button
              type="button"
              className="icon-btn"
              aria-label={`History of ${entry.name}`}
              title="History"
              onClick={onHistory}
            >
              <HistoryIcon />
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={`Delete ${entry.name}`}
              title="Delete"
              disabled={readOnly}
              onClick={onDelete}
            >
              <DeleteIcon />
            </button>
          </div>
        )}
      </td>
    </tr>
  );
}

export default CatalogManager;
