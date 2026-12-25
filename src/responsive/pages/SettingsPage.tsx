import { type ReactNode, useState } from 'react';
import { useNavigate } from 'react-router';
import { useDefaultOverlayStates, useOverlays } from '@/api/maps';
import { useWmtsLayers } from '@/api/wmtsLayers';
import { preferDesktop } from '@/app/mobileRoute';
import { allowedViews, displayName, isAdmin, useSession } from '@/app/session';
import { useInstanceState } from '@/api/instanceSwitch';
import { storageSupported } from '@/api/storageEstimate';
import Alert from '@/components/Alert';
import InstancePicker from '@/components/InstancePicker';
import ResetAppDialog from '@/components/ResetAppDialog';
import StorageUsage from '@/components/StorageUsage';
import SymbolIcon from '@/components/symbols/SymbolIcon';
import OverlayDownloadButton from '@/pages/dashboard/widgets/Map/OverlayDownloadButton';
import { defaultOverlayState, type OverlayState } from '@/pages/dashboard/widgets/Map/overlayState';
import { setOverlay, useOverlaySettings } from '../overlaySettings';
import { setThemeSetting, type ThemeSetting, useThemeSetting } from '../themeSetting';
import styles from './SettingsPage.module.scss';

// What the Map tab draws over its base map: the tile server's overlays, if
// one is configured (tilesBaseUrl), and the WMTS layers.
function OverlaySettings() {
  const { overlays, error } = useOverlays();
  const { items: wmtsLayers, error: wmtsError } = useWmtsLayers();
  const state = useOverlaySettings();
  const defaults = useDefaultOverlayStates();
  const listed = overlays?.enabled ? overlays.overlays : [];
  const stateOf = (id: string) => state[id] ?? defaults[id] ?? defaultOverlayState;
  return (
    <>
      {error && <Alert severity="warning">Overlays: {error}</Alert>}
      {wmtsError && <Alert severity="warning">WMTS layers: {wmtsError}</Alert>}
      {(listed.length > 0 || wmtsLayers.length > 0) && (
        <section className={styles.section} aria-labelledby="settings-overlays">
          <h2 id="settings-overlays" className={styles.legend}>
            Map overlays
          </h2>
          <ul className={styles.list}>
            {listed.map((o) => (
              <OverlayRow
                key={o.id}
                overlay={o}
                state={stateOf(o.id)}
                action={<OverlayDownloadButton overlay={o} name={o.name || o.id} />}
              />
            ))}
            {wmtsLayers.map((l) => (
              <OverlayRow key={l.id} overlay={l} state={stateOf(l.id)} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function OverlayRow({
  overlay: o,
  state: s,
  action,
}: {
  overlay: { id: string; name: string; description: string };
  state: OverlayState;
  action?: ReactNode;
}) {
  const name = o.name || o.id;
  return (
    <li className={styles.overlay}>
      <div className={styles.overlayHead}>
        <label className={styles.overlayName}>
          <span className={styles.text}>
            <span>{name}</span>
            {o.description && <span className={styles.secondary}>{o.description}</span>}
          </span>
          <input
            type="checkbox"
            className={styles.switch}
            role="switch"
            checked={s.on}
            onChange={(e) => setOverlay(o.id, { ...s, on: e.target.checked })}
          />
        </label>
        {action}
      </div>
      {s.on && (
        <label className={styles.opacity}>
          <span className={styles.secondary}>Opacity</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={s.opacity}
            aria-label={`Opacity of ${name}`}
            onChange={(e) => setOverlay(o.id, { ...s, opacity: Number(e.target.value) })}
          />
          <span className={styles.percent}>{Math.round(s.opacity * 100)} %</span>
        </label>
      )}
    </li>
  );
}

// Which instance the app uses; hidden without a local cache.
function ConnectionSettings() {
  const { instances } = useInstanceState();
  if (instances.length < 2) return null;
  return (
    <section className={styles.section} aria-labelledby="settings-connection">
      <h2 id="settings-connection" className={styles.legend}>
        Connection
      </h2>
      <div className={`${styles.list} ${styles.padded}`}>
        <InstancePicker labelledBy="settings-connection" />
      </div>
    </section>
  );
}

const themeOptions: readonly { value: ThemeSetting; label: string; icon: string }[] = [
  { value: 'system', label: 'System', icon: 'brightness_auto' },
  { value: 'light', label: 'Light', icon: 'light_mode' },
  { value: 'dark', label: 'Dark', icon: 'dark_mode' },
];

// Radios rather than buttons, so arrow keys move between them as in any
// single choice.
function ThemeSettings() {
  const setting = useThemeSetting();
  return (
    <section className={styles.section} aria-labelledby="settings-appearance">
      <h2 id="settings-appearance" className={styles.legend}>
        Appearance
      </h2>
      <div className={styles.list}>
        <fieldset className={styles.theme}>
          <legend className={styles.themeLegend}>Theme</legend>
          <div className={styles.segments}>
            {themeOptions.map((o) => (
              <label key={o.value} className={styles.segment}>
                <input
                  type="radio"
                  name="theme"
                  value={o.value}
                  checked={setting === o.value}
                  onChange={() => setThemeSetting(o.value)}
                />
                <SymbolIcon name={o.icon} />
                <span>{o.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </section>
  );
}

function SettingsPage() {
  const { principal, mode, logout } = useSession();
  const navigate = useNavigate();
  const [resetting, setResetting] = useState(false);

  // Remembered in this browser, so opening / on this phone no longer sends it
  // back here; the desktop's TMD-SPA → Responsive View undoes it.
  const toDesktop = () => {
    preferDesktop(true);
    void navigate('/');
  };

  const signOut = () => {
    logout().catch((err: unknown) =>
      window.alert(`Cannot log out: ${err instanceof Error ? err.message : String(err)}`),
    );
  };

  const account: [string, string | undefined][] = [
    ['Name', displayName(principal)],
    ['Username', principal.username],
    ['Email', principal.email],
    ['Signed in with', mode === 'proxy' ? 'Client certificate' : 'Authentik'],
    ['Groups', principal.groups.join(', ') || undefined],
    ['Role', isAdmin(principal) ? 'Administrator' : undefined],
  ];

  return (
    <div className={styles.page}>
      <h1 className={styles.heading}>Settings</h1>

      <section className={styles.section} aria-labelledby="settings-account">
        <h2 id="settings-account" className={styles.legend}>
          Account
        </h2>
        <dl className={styles.list}>
          {account.map(
            ([label, value]) =>
              value && (
                <div key={label} className={styles.row}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ),
          )}
        </dl>
      </section>

      <ConnectionSettings />

      <ThemeSettings />

      <OverlaySettings />

      {storageSupported() && (
        <section className={styles.section} aria-labelledby="settings-storage">
          <h2 id="settings-storage" className={styles.legend}>
            Storage
          </h2>
          <div className={`${styles.list} ${styles.padded}`}>
            <StorageUsage />
          </div>
        </section>
      )}

      {/* Hidden for a user function without the desktop view. */}
      {allowedViews(principal).desktop && (
        <section className={styles.section} aria-labelledby="settings-view">
          <h2 id="settings-view" className={styles.legend}>
            View
          </h2>
          <div className={styles.list}>
            <button type="button" className={styles.action} onClick={toDesktop}>
              <SymbolIcon name="desktop_windows" />
              <span className={styles.text}>
                <span>Desktop view</span>
                <span className={styles.secondary}>
                  Opens the dashboard and keeps it on this device
                </span>
              </span>
              <SymbolIcon name="chevron_right" />
            </button>
          </div>
        </section>
      )}

      <section className={styles.section} aria-labelledby="settings-session">
        <h2 id="settings-session" className={styles.legend}>
          Session
        </h2>
        <div className={styles.list}>
          <button type="button" className={`${styles.action} ${styles.danger}`} onClick={signOut}>
            <SymbolIcon name="logout" />
            <span className={styles.text}>Log out</span>
          </button>
          <button
            type="button"
            className={`${styles.action} ${styles.danger}`}
            onClick={() => setResetting(true)}
          >
            <SymbolIcon name="restart_alt" />
            <span className={styles.text}>
              <span>Reset app</span>
              <span className={styles.secondary}>
                Deletes all its data in this browser and signs out
              </span>
            </span>
          </button>
        </div>
        {resetting && <ResetAppDialog onCancel={() => setResetting(false)} />}
      </section>
    </div>
  );
}

export default SettingsPage;
