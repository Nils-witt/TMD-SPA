import { useState } from 'react';
import { useReadOnly } from '@/api/connectivity';
import { useWmtsLayers, type WmtsLayer, wmtsLayersApi } from '@/api/wmtsLayers';
import ConfirmDialog from '@/components/ConfirmDialog';
import { FormError, SectionText } from '@/components/form';
import { DeleteIcon, EditIcon, HistoryIcon } from '@/components/icons';
import Spinner from '@/components/Spinner';
import { useWidgetWindows } from '@/components/widgetWindow/widgetWindowContext';
import { formatTime } from '../shared/logbookEntries';
import styles from '../shared/CatalogManager.module.scss';
import LayerForm from './LayerForm';

// The collection is the shared one the maps read, so a reload after a write
// changes what they offer.
function WmtsLayersWidget() {
  const collection = useWmtsLayers();
  const { openWidget } = useWidgetWindows();
  const readOnly = useReadOnly();
  const [editing, setEditing] = useState<WmtsLayer | null>(null);
  const [deleting, setDeleting] = useState<WmtsLayer | null>(null);

  return (
    <div>
      <SectionText>
        <span className="muted">
          Layers of public WMTS servers that every map offers as overlays. Every user&apos;s browser
          loads them itself, without signing in, so the server must be public and allow this app
          (CORS). Everyone can see the URLs, also a key in them.
        </span>
      </SectionText>
      {/* Offline nothing can be written. */}
      {!readOnly && (
        <LayerForm
          // Another entry, or none after saving, starts afresh.
          key={editing?.id ?? 'new'}
          entry={editing}
          save={async (input) => {
            await (editing ? wmtsLayersApi.patch(editing.id, input) : wmtsLayersApi.create(input));
            await collection.reload();
            setEditing(null);
          }}
          onCancel={editing ? () => setEditing(null) : undefined}
        />
      )}
      {collection.loading ? (
        <Spinner compact />
      ) : (
        <div className={`${styles.tableWrap} mt`}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Name</th>
                <th>Layer</th>
                <th>Zoom</th>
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
                    No WMTS layers yet.
                  </td>
                </tr>
              )}
              {collection.items.map((l) => (
                <tr key={l.id} className={l.id === editing?.id ? styles.highlight : undefined}>
                  <td>{l.name}</td>
                  <td title={l.tile_url}>
                    {l.layer}{' '}
                    <span className={styles.dimmed}>{new URL(l.capabilities_url).host}</span>
                  </td>
                  <td>
                    {l.min_zoom}–{l.max_zoom}
                  </td>
                  <td className={styles.meta}>
                    {formatTime(l.updated_at)} · {l.updated_by}
                  </td>
                  <td className={styles.actions}>
                    <span className={styles.actionRow}>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Edit ${l.name}`}
                        title="Edit"
                        disabled={readOnly}
                        onClick={() => setEditing(l)}
                      >
                        <EditIcon />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`History of ${l.name}`}
                        title="History"
                        onClick={() =>
                          openWidget('AuditLog', { entityType: 'wmts_layers', entityId: l.id })
                        }
                      >
                        <HistoryIcon />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Delete ${l.name}`}
                        title="Delete"
                        disabled={readOnly}
                        onClick={() => setDeleting(l)}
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
      <FormError error={collection.error} onClose={() => void collection.reload()} />
      {deleting && (
        <ConfirmDialog
          title="Delete WMTS layer"
          message={
            <>
              <SectionText>Delete the WMTS layer “{deleting.name}”?</SectionText>
              <SectionText>Maps that show it stop doing so.</SectionText>
            </>
          }
          confirmLabel="Delete"
          onConfirm={async () => {
            await wmtsLayersApi.remove(deleting.id);
            if (editing?.id === deleting.id) setEditing(null);
            setDeleting(null);
            await collection.reload();
          }}
          onCancel={() => setDeleting(null)}
        />
      )}
    </div>
  );
}

export default WmtsLayersWidget;
