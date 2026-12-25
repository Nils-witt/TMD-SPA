import { type FormEvent, useId, useState } from 'react';
import { useReadOnly } from '@/api/connectivity';
import {
  type InstanceEntry,
  type InstanceInput,
  type InstanceKind,
  instancesApi,
  useInstanceEntries,
} from '@/api/instances';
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
import { formatTime } from '../shared/logbookEntries';
import styles from '../shared/CatalogManager.module.scss';
import { blankInstance, changedFields, inputOf, trimmed } from './instanceForm';

const kindLabels: Record<InstanceKind, string> = { cloud: 'Cloud', cache: 'Local cache' };

const urlFields: { legend: string; oidc: keyof InstanceInput; mtls: keyof InstanceInput }[] = [
  { legend: 'API', oidc: 'api_url', mtls: 'mtls_api_url' },
  { legend: 'Address directory', oidc: 'address_url', mtls: 'mtls_address_url' },
  { legend: 'Tile server', oidc: 'tiles_url', mtls: 'mtls_tiles_url' },
];

// The instances of the stack every browser may connect to: they decide where
// the users' tokens go and which servers get the data, hence the admin group
// only.
function InstancesWidget() {
  const collection = useInstanceEntries();
  const { openWidget } = useWidgetWindows();
  const readOnly = useReadOnly();
  const [editing, setEditing] = useState<InstanceEntry | 'new' | null>(null);
  const [deleting, setDeleting] = useState<InstanceEntry | null>(null);

  return (
    <div>
      <SectionText>
        <span className="muted">
          The cloud and its read-only local caches, for example in vehicles. The app connects to a
          cache while the cloud cannot be reached, or when the user chooses it. A cache gets the
          data only with its server ID and public key, which its API logs at startup.
        </span>
      </SectionText>
      <SectionHeading>Instances</SectionHeading>
      {collection.loading ? (
        <Spinner compact />
      ) : (
        <div className={`${styles.tableWrap} mt`}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Name</th>
                <th>Kind</th>
                <th>API</th>
                <th>Changed</th>
                <th>
                  <span className={styles.hidden}>Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {collection.items.length === 0 && (
                <tr>
                  <td colSpan={5} className="muted">
                    No instances yet: the app uses only the API of its config.json.
                  </td>
                </tr>
              )}
              {collection.items.map((i) => (
                <tr key={i.id}>
                  <td>
                    {i.name}
                    {!i.enabled && <span className="muted"> · disabled</span>}
                  </td>
                  <td>
                    {kindLabels[i.kind]}
                    {i.kind === 'cache' && i.server_id === '' && (
                      <span className="muted"> · gets no data</span>
                    )}
                  </td>
                  <td>
                    <span className={styles.dimmed}>{i.api_url}</span>
                  </td>
                  <td className={styles.meta}>
                    {formatTime(i.updated_at)} · {i.updated_by}
                  </td>
                  <td className={styles.actions}>
                    <span className={styles.actionRow}>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Edit ${i.name}`}
                        title="Edit"
                        disabled={readOnly}
                        onClick={() => setEditing(i)}
                      >
                        <EditIcon />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`History of ${i.name}`}
                        title="History"
                        onClick={() =>
                          openWidget('AuditLog', { entityType: 'instances', entityId: i.id })
                        }
                      >
                        <HistoryIcon />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Delete ${i.name}`}
                        title="Delete"
                        disabled={readOnly}
                        onClick={() => setDeleting(i)}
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
      {/* Closing it tries again. */}
      <FormError error={collection.error} onClose={() => void collection.reload()} />
      {editing === null ? (
        !readOnly && (
          <div className="mt">
            <button type="button" className="btn" onClick={() => setEditing('new')}>
              Add Instance
            </button>
          </div>
        )
      ) : (
        <InstanceForm
          key={editing === 'new' ? 'new' : editing.id}
          entry={editing === 'new' ? null : editing}
          readOnly={readOnly}
          onSaved={async () => {
            setEditing(null);
            await collection.reload();
          }}
          onCancel={() => setEditing(null)}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete instance"
          message={
            <>
              <SectionText>Delete the instance “{deleting.name}”?</SectionText>
              <SectionText>
                The app no longer offers it, and it gets no more data. What it already holds stays
                on it.
              </SectionText>
            </>
          }
          confirmLabel="Delete"
          onConfirm={async () => {
            await instancesApi.remove(deleting.id);
            setDeleting(null);
            if (editing !== null && editing !== 'new' && editing.id === deleting.id) {
              setEditing(null);
            }
            await collection.reload();
          }}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

type InstanceFormProps = {
  // null creates one.
  entry: InstanceEntry | null;
  readOnly: boolean;
  onSaved: () => Promise<void>;
  onCancel: () => void;
};

function InstanceForm({ entry, readOnly, onSaved, onCancel }: InstanceFormProps) {
  const [values, setValues] = useState<InstanceInput>(() =>
    entry ? inputOf(entry) : blankInstance,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const set = (patch: Partial<InstanceInput>) => setValues((v) => ({ ...v, ...patch }));
  // One identifies the instance, the other proves it.
  const halfIdentity = (values.server_id.trim() === '') !== (values.public_key.trim() === '');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      if (!entry) await instancesApi.create(trimmed(values));
      else {
        const changes = changedFields(entry, values);
        if (Object.keys(changes).length > 0) await instancesApi.patch(entry.id, changes);
      }
      await onSaved();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const urlInput = (key: keyof InstanceInput, label: string, required = false) => (
    <FieldRow key={key} id={`${id}-${key}`} label={label} marked={required} wrapLabel>
      <input
        id={`${id}-${key}`}
        className="grow"
        type="url"
        placeholder={required ? 'https://api.elw1.example.org' : ''}
        value={String(values[key])}
        maxLength={2048}
        onChange={(e) => set({ [key]: e.target.value })}
        autoComplete="off"
        required={required}
      />
    </FieldRow>
  );

  return (
    <WidgetForm onSubmit={(e) => void submit(e)}>
      <Section legend={entry ? `Edit ${entry.name}` : 'New instance'} disabled={readOnly || busy}>
        <FieldRow id={`${id}-name`} label="Name" marked>
          <input
            id={`${id}-name`}
            className="grow"
            value={values.name}
            onChange={(e) => set({ name: e.target.value })}
            autoComplete="off"
            required
          />
        </FieldRow>
        <FieldRow id={`${id}-kind`} label="Kind" marked>
          <select
            id={`${id}-kind`}
            className="grow"
            value={values.kind}
            onChange={(e) => set({ kind: e.target.value as InstanceKind })}
          >
            {(Object.keys(kindLabels) as InstanceKind[]).map((k) => (
              <option key={k} value={k}>
                {kindLabels[k]}
              </option>
            ))}
          </select>
        </FieldRow>
        <FieldRow id={`${id}-enabled`} label="Enabled">
          <input
            id={`${id}-enabled`}
            type="checkbox"
            checked={values.enabled}
            onChange={(e) => set({ enabled: e.target.checked })}
          />
        </FieldRow>
      </Section>
      {urlFields.map((f) => (
        <Section key={f.oidc} legend={f.legend} disabled={readOnly || busy}>
          {urlInput(f.oidc, 'URL', f.oidc === 'api_url')}
          {urlInput(f.mtls, 'Client certificate URL')}
        </Section>
      ))}
      <Section legend="Units server" disabled={readOnly || busy}>
        <SectionText>
          <span className="muted">
            Only for the other instances: caches get missing units there.
          </span>
        </SectionText>
        {urlInput('units_url', 'URL')}
      </Section>
      <Section legend="Identity" disabled={readOnly || busy}>
        <SectionText>
          <span className="muted">
            Logged by its API at startup. With both, the instance may get the replicated data.
          </span>
        </SectionText>
        <FieldRow id={`${id}-server`} label="Server ID">
          <input
            id={`${id}-server`}
            className="grow"
            value={values.server_id}
            onChange={(e) => set({ server_id: e.target.value })}
            autoComplete="off"
            spellCheck={false}
          />
        </FieldRow>
        <FieldRow id={`${id}-key`} label="Public key">
          <textarea
            id={`${id}-key`}
            className="grow"
            rows={4}
            placeholder="-----BEGIN PUBLIC KEY-----"
            value={values.public_key}
            maxLength={4096}
            onChange={(e) => set({ public_key: e.target.value })}
            autoComplete="off"
            spellCheck={false}
          />
        </FieldRow>
      </Section>
      <FormActions
        submitLabel={entry ? 'Save' : 'Create'}
        busy={busy}
        canSubmit={
          !readOnly && !halfIdentity && values.name.trim() !== '' && values.api_url.trim() !== ''
        }
        onDiscard={onCancel}
        discardLabel="Cancel"
        aside={halfIdentity ? 'Server ID and public key belong together.' : undefined}
      />
      <FormError error={error} onClose={() => setError(null)} />
    </WidgetForm>
  );
}

export default InstancesWidget;
