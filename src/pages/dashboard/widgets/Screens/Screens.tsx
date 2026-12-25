import { useMemo, useState } from 'react';
import { useOffline } from '@/api/connectivity';
import { type Screen, screensApi, useScreens } from '@/api/screens';
import ConfirmDialog from '@/components/ConfirmDialog';
import { FormError, SectionText } from '@/components/form';
import Spinner from '@/components/Spinner';
import styles from '../shared/CatalogManager.module.scss';
import LinkDialog from './LinkDialog';
import { sortScreens } from './screenText';
import SendDialog from './SendDialog';
import { type SendKind, sendKinds, sendLabels } from './sendKinds';

const moment = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const when = (iso: string) => moment.format(new Date(iso));

const noScreens: readonly Screen[] = [];

type Open =
  | { dialog: 'link' | 'unlink'; screen: Screen }
  | { dialog: 'send'; kind: SendKind; screen: Screen }
  | null;

// The displays showing /screen: those waiting for a link and those linked to
// the session's scope.
function ScreensWidget() {
  const { data, error, reload } = useScreens();
  const offline = useOffline();
  const [open, setOpen] = useState<Open>(null);
  const screens = useMemo(() => sortScreens(data?.screens ?? noScreens), [data]);

  if (data === undefined && error === null) return <Spinner compact />;

  const close = () => setOpen(null);
  const done = () => {
    close();
    void reload();
  };

  return (
    <>
      <SectionText>
        <span className="muted">
          Open {window.location.origin}/screen on a display, then link it here by the name it shows.
        </span>
      </SectionText>
      <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Screen</th>
              <th>Link</th>
              <th>Shows</th>
              <th>Last seen</th>
              <th>
                <span className={styles.hidden}>Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {screens.length === 0 && (
              <tr>
                <td colSpan={5} className="muted">
                  No screens.
                </td>
              </tr>
            )}
            {screens.map((s) => (
              <tr key={s.id} title={s.user_agent || undefined}>
                <td translate="no">{s.name}</td>
                <td>
                  {s.link ? (
                    `Until ${when(s.link.expires_at)}, by ${s.link.linked_by}`
                  ) : (
                    <span className="muted">Not linked</span>
                  )}
                </td>
                <td>{s.link && shows(s.link)}</td>
                <td>{when(s.last_seen)}</td>
                <td className={styles.actions}>
                  {s.link ? (
                    <>
                      {sendKinds.map((kind) => (
                        <button
                          key={kind}
                          type="button"
                          className="btn small"
                          disabled={offline}
                          aria-label={`Send ${sendLabels[kind].toLowerCase()} to ${s.name}`}
                          onClick={() => setOpen({ dialog: 'send', kind, screen: s })}
                        >
                          {sendLabels[kind]}
                        </button>
                      ))}
                      <button
                        type="button"
                        className="btn small"
                        disabled={offline}
                        onClick={() => setOpen({ dialog: 'link', screen: s })}
                      >
                        Change…
                      </button>
                      <button
                        type="button"
                        className="btn small"
                        disabled={offline}
                        onClick={() => setOpen({ dialog: 'unlink', screen: s })}
                      >
                        Unlink…
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="btn small"
                      disabled={offline}
                      onClick={() => setOpen({ dialog: 'link', screen: s })}
                    >
                      Link…
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <FormError error={error} onClose={() => void reload()} />
      {open?.dialog === 'link' && data && (
        <LinkDialog
          screen={open.screen}
          maxSeconds={data.link_max_seconds}
          onDone={done}
          onCancel={close}
        />
      )}
      {open?.dialog === 'send' && (
        <SendDialog
          kind={open.kind}
          screens={screens.filter((s) => s.link !== null)}
          selected={[open.screen.id]}
          onDone={done}
          onCancel={close}
        />
      )}
      {open?.dialog === 'unlink' && (
        <ConfirmDialog
          title={`Unlink ${open.screen.name}?`}
          message="It deletes what it shows and waits to be linked again."
          confirmLabel="Unlink Screen"
          onCancel={close}
          onConfirm={async () => {
            await screensApi.unlink(open.screen.id);
            done();
          }}
        />
      )}
    </>
  );
}

const shows = (link: NonNullable<Screen['link']>) =>
  [
    link.state.layout && 'Layout',
    link.state.selection && 'Mission',
    link.state.map && 'Map view',
    link.patients && 'Patients',
    link.messages && 'Messages',
  ]
    .filter(Boolean)
    .join(', ') || 'Nothing yet';

export default ScreensWidget;
