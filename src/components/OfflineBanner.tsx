import { lastApiAnswer, useOffline } from '@/api/connectivity';
import { switchNow, useInstanceState, type Waiting } from '@/api/instanceSwitch';
import { type Instance } from '@/api/instances';
import { onScreen } from '@/api/screenMode';
import { formatMoment } from './instanceText';
import SymbolIcon from './symbols/SymbolIcon';
import styles from './OfflineBanner.module.scss';

// Why the app has not switched to `to` by itself yet, and the button that
// does it now.
function WaitingSwitch({ waiting, to }: { waiting: Waiting; to: Instance }) {
  const text =
    waiting.reason === 'signIn'
      ? `${to.name} can be reached again: log in there`
      : `${to.name} can be reached: save or discard your input to switch`;
  return (
    <>
      <span className={styles.text}>{text}</span>
      <button type="button" className="btn" onClick={switchNow}>
        {waiting.reason === 'signIn' ? 'Log In' : 'Switch Now'}
      </button>
    </>
  );
}

// Shows while changes are disabled: offline, or at a local cache.
// floating: over the dashboard, whose widgets are placed absolutely below the
// menu bar. Otherwise a bar at the top of the scrolling content (/m).
function OfflineBanner({ floating = false }: { floating?: boolean }) {
  const offline = useOffline();
  const { instances, active, health, waiting } = useInstanceState();
  const cache = active.kind === 'cache';
  const to = waiting && instances.find((i) => i.id === waiting.id);
  if (!offline && !cache && !to) return null;

  const last = lastApiAnswer();
  // At a cache its data can be older than its last answer.
  const synced = health.get(active.id)?.status?.synced_at;
  const from = cache && synced ? Date.parse(synced) : offline ? last : null;
  return (
    <div role="status" className={`${styles.banner} ${floating ? styles.floating : styles.bar}`}>
      <SymbolIcon name={offline ? 'cloud_off' : 'dns'} />
      <span className={styles.text}>
        {cache && `${active.name} (local cache)`}
        {cache && offline && ' · '}
        {offline && 'Offline'}
        {from !== null && ` · data from ${formatMoment(from)}`}
        {(offline || cache) && !onScreen() && ' · changes are disabled'}
      </span>
      {to && waiting && <WaitingSwitch waiting={waiting} to={to} />}
    </div>
  );
}

export default OfflineBanner;
