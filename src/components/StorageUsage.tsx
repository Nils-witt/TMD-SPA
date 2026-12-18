import { useState } from 'react';
import {
  formatBytes,
  requestPersistence,
  storageSupported,
  useStorageState,
} from '@/api/storageEstimate';
import styles from './StorageUsage.module.scss';

// The browser storage the app uses and whether it is kept, with a button to
// ask for that; in the desktop Map Options and /m's Settings, beside the
// overlay downloads it matters for. Nothing where the browser cannot tell.
function StorageUsage() {
  const storage = useStorageState();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  if (!storageSupported() || !storage) return null;

  const persist = async () => {
    setBusy(true);
    setMessage('');
    try {
      setMessage(
        (await requestPersistence())
          ? 'Storage is now persistent.'
          : 'The browser declined. Installing the app or bookmarking it may help.',
      );
    } catch {
      setMessage('Persistent storage could not be requested.');
    } finally {
      setBusy(false);
    }
  };

  const { usage, quota, persisted, canPersist } = storage;
  return (
    <div className={styles.storage}>
      {usage !== null && quota !== null && (
        <>
          <span>
            {formatBytes(usage)} used of {formatBytes(quota)} available
          </span>
          <progress
            className={styles.bar}
            max={Math.max(quota, 1)}
            value={usage}
            aria-label="Storage used"
          />
        </>
      )}
      <div className={styles.persistence}>
        <span className={styles.secondary}>
          {persisted
            ? 'Persistent: the browser keeps the offline data.'
            : 'Best effort: the browser may delete the offline data, maps included, when space runs low.'}
        </span>
        {!persisted && canPersist && (
          <button
            type="button"
            className="btn small"
            disabled={busy}
            onClick={() => void persist()}
          >
            {busy ? 'Asking…' : 'Make persistent'}
          </button>
        )}
      </div>
      <span className={styles.secondary} aria-live="polite">
        {message}
      </span>
    </div>
  );
}

export default StorageUsage;
