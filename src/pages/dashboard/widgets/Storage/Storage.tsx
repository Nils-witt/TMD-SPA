import { useState } from 'react';
import { useOverlays } from '@/api/maps';
import {
  deleteBlocker,
  deleteStoragePart,
  refreshBreakdown,
  type StoragePart,
  useStorageBreakdown,
} from '@/api/storageBreakdown';
import {
  formatBytes,
  refreshStorage,
  storageSupported,
  useStorageState,
} from '@/api/storageEstimate';
import ConfirmDialog from '@/components/ConfirmDialog';
import { SectionHeading, SectionText } from '@/components/form';
import { DeleteIcon } from '@/components/icons';
import ResetAppDialog from '@/components/ResetAppDialog';
import Spinner from '@/components/Spinner';
import StorageUsage from '@/components/StorageUsage';
import tableStyles from '../shared/CatalogManager.module.scss';
import WidgetActionBar, { WidgetAction } from '../shared/WidgetActionBar';
import { EmptyState } from '../shared/WidgetStates';
import styles from './Storage.module.scss';

const offlineLabels = {
  missions: 'Missions (offline copy)',
  files: 'Attachments and reports',
  other: 'Other API data',
} as const;

function partLabel(part: StoragePart, overlayName: (id: string) => string | undefined) {
  switch (part.kind) {
    case 'app':
      return { what: 'App files', detail: 'For starting without a connection' };
    case 'config':
      return { what: 'Server addresses', detail: 'config.json' };
    case 'overlay':
      return {
        what: `Overlay ${overlayName(part.mapId) ?? 'no longer listed'}`,
        detail: `Version ${part.version}`,
      };
    case 'basemap':
      return { what: 'Basemap', detail: part.host };
    case 'offline':
      return { what: offlineLabels[part.name], detail: 'Offline data' };
    default:
      return { what: part.name, detail: 'Cache' };
  }
}

// What follows a delete, in the confirmation.
function deleteEffect(part: StoragePart): string {
  switch (part.kind) {
    case 'app':
      return 'The app then starts only with a connection, until its next update stores them again.';
    case 'config':
      return 'The app stores it again on its next start with a connection; until then it may not start offline.';
    case 'overlay':
      return 'The map loads its tiles from the tile server again. Download it again to use it offline.';
    case 'basemap':
      return `The map loads them from ${part.host} again when shown.`;
    case 'offline':
      return part.name === 'files'
        ? 'They are downloaded again when opened, and those of open missions in the background.'
        : 'The app loads it from the API again when shown; until then it is not available offline.';
    default:
      return 'The app may store it again.';
  }
}

// The storage section of Map Options and /m's Settings, and below it what
// takes the space, as measured by the app (storageBreakdown.ts). Measuring
// reads every cached response's size, so it runs when the widget opens and
// on Refresh only.
function Storage() {
  const storage = useStorageState();
  const { overlays } = useOverlays();
  const { parts, error } = useStorageBreakdown();
  const [resetting, setResetting] = useState(false);
  const [deleting, setDeleting] = useState<{ part: StoragePart; what: string } | null>(null);

  const overlayName = (id: string) => overlays?.overlays.find((o) => o.id === id)?.name;
  const measured = parts?.reduce((sum, p) => sum + p.bytes, 0) ?? 0;
  // Browser overhead, opaque responses' padding and anything not the app's.
  const rest = storage?.usage != null && parts ? storage.usage - measured : 0;

  return (
    <>
      <WidgetActionBar label="Storage actions">
        <WidgetAction
          onClick={() => {
            void refreshStorage();
            void refreshBreakdown();
          }}
        >
          Refresh
        </WidgetAction>
        <WidgetAction onClick={() => setResetting(true)}>Reset App…</WidgetAction>
      </WidgetActionBar>
      {storageSupported() ? (
        <StorageUsage />
      ) : (
        <EmptyState>This browser does not tell how much storage the app uses in all.</EmptyState>
      )}
      <SectionHeading>What uses it</SectionHeading>
      {error !== null && <p className={styles.error}>{error}</p>}
      {parts === null ? (
        error === null && <Spinner compact />
      ) : parts.length === 0 ? (
        <EmptyState className="">Nothing stored.</EmptyState>
      ) : (
        <div className={tableStyles.tableWrap}>
          <table className={`${tableStyles.table} ${styles.table}`}>
            <thead>
              <tr>
                <th scope="col">What</th>
                <th scope="col" className={styles.number}>
                  Entries
                </th>
                <th scope="col" className={styles.number}>
                  Size
                </th>
                <th scope="col" aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {parts.map((part) => {
                const { what, detail } = partLabel(part, overlayName);
                const approximate = part.kind === 'offline' && part.approximate;
                return (
                  <tr key={`${part.kind}:${part.name}`}>
                    <td>
                      <span className={styles.what}>{what}</span>
                      <span className={styles.detail}>{detail}</span>
                    </td>
                    <td className={styles.number}>{part.items.toLocaleString()}</td>
                    <td
                      className={styles.number}
                      title={approximate ? 'Estimated from the stored records' : undefined}
                    >
                      {approximate && '≈ '}
                      {formatBytes(part.bytes)}
                    </td>
                    <td className={styles.actions}>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Delete ${what}${detail ? `, ${detail}` : ''}`}
                        title={deleteBlocker(part) ?? 'Delete'}
                        disabled={deleteBlocker(part) !== null}
                        onClick={() => setDeleting({ part, what: `${what} (${detail})` })}
                      >
                        <DeleteIcon />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {rest > 0 && (
                <tr>
                  <td>
                    <span className={styles.what}>Not itemized</span>
                    <span className={styles.detail}>Browser overhead and other data</span>
                  </td>
                  <td className={styles.number} />
                  <td className={styles.number}>{formatBytes(rest)}</td>
                  <td />
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      {resetting && <ResetAppDialog onCancel={() => setResetting(false)} />}
      {deleting && (
        <ConfirmDialog
          title="Delete stored data"
          message={
            <>
              <SectionText>
                Delete {deleting.what}, {formatBytes(deleting.part.bytes)}?
              </SectionText>
              <SectionText>{deleteEffect(deleting.part)}</SectionText>
            </>
          }
          confirmLabel="Delete"
          onConfirm={async () => {
            await deleteStoragePart(deleting.part);
            setDeleting(null);
          }}
          onCancel={() => setDeleting(null)}
        />
      )}
    </>
  );
}

export default Storage;
