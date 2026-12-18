import type { Overlay } from '@/api/maps';
import { cacheStorageAvailable } from '@/api/mapCaches';
import {
  downloadOverlay,
  type OverlayDownloadState,
  useOverlayDownload,
} from '@/api/overlayDownload';
import SymbolIcon from '@/components/symbols/SymbolIcon';
import styles from './Map.module.scss';

function describe(s: OverlayDownloadState, name: string): { icon: string; text: string } {
  switch (s.status) {
    case 'downloading':
      return {
        icon: 'downloading',
        text: s.total > 0 ? `${Math.floor((s.done / s.total) * 100)} %` : 'Starting…',
      };
    case 'done':
      return {
        icon: 'offline_pin',
        text: `${name} is available offline (${s.total.toLocaleString()} tiles)`,
      };
    case 'partial':
      return {
        icon: 'sync_problem',
        text: `${s.cached.toLocaleString()} of ${s.total.toLocaleString()} tiles downloaded. Download the rest`,
      };
    case 'error':
      return { icon: 'error', text: `Download failed: ${s.message}. Try again` };
    default:
      return { icon: 'download_for_offline', text: `Download ${name} for offline use` };
  }
}

// Downloads every tile of the overlay's current version, used by the
// desktop's Map Options and /m's Settings. Hidden where the browser has no
// Cache Storage (plain http).
function OverlayDownloadButton({ overlay, name }: { overlay: Overlay; name: string }) {
  const state = useOverlayDownload(overlay);
  if (!cacheStorageAvailable()) return null;
  const { icon, text } = describe(state, name);
  const downloading = state.status === 'downloading';
  return (
    <span className={styles.download}>
      <button
        type="button"
        className="icon-btn"
        aria-label={downloading ? `Downloading ${name}` : text}
        title={downloading ? `Downloading ${name}` : text}
        disabled={downloading}
        onClick={() => void downloadOverlay(overlay)}
      >
        <SymbolIcon
          name={icon}
          className={
            state.status === 'done'
              ? styles.downloadDone
              : state.status === 'error' || state.status === 'partial'
                ? styles.downloadProblem
                : ''
          }
        />
      </button>
      <span className={styles.downloadProgress} aria-live="polite">
        {downloading ? text : ''}
      </span>
    </span>
  );
}

export default OverlayDownloadButton;
