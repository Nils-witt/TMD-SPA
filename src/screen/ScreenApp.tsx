import { useEffect } from 'react';
import EventsProvider from '@/api/EventsProvider';
import { useInstanceState } from '@/api/instanceSwitch';
import ResourceProvider from '@/api/ResourceProvider';
import { useResource } from '@/api/resource';
import { screenSelfPath } from '@/api/screens';
import { formatDocumentTitle } from '@/app/pageTitle';
import ErrorBoundary from '@/components/ErrorBoundary';
import InstancePicker from '@/components/InstancePicker';
import OfflineBanner from '@/components/OfflineBanner';
import Spinner from '@/components/Spinner';
import LinkedScreen from './LinkedScreen';
import { screenSession, useScreenSession } from './screenSession';
import ScreenUpdate from './ScreenUpdate';
import styles from './Screen.module.scss';

const refreshSelf = () => screenSession.refresh();

// The event stream announces a link, its end and what is sent.
function SelfSync() {
  useResource(screenSelfPath, refreshSelf, { persist: false });
  return null;
}

// /screen: a display without a user. It shows its name until an operator links
// it, then what they send, until the link ends.
function ScreenApp() {
  const { self, dataKey, clearing, error } = useScreenSession();
  const name = self?.name;

  useEffect(() => {
    document.title = formatDocumentTitle(name ? `Screen ${name}` : 'Screen');
  }, [name]);

  const link = dataKey === '' ? null : self?.link;
  let content = <Spinner />;
  if (!clearing && self === null && error !== null) content = <WaitingScreen error={error} />;
  if (!clearing && self !== null) {
    // Nothing loaded for one link is shown for another.
    content = (
      <ResourceProvider key={dataKey || self.id}>
        <EventsProvider mode="oidc">
          <SelfSync />
          {link ? <LinkedScreen self={self} link={link} /> : <WaitingScreen name={self.name} />}
        </EventsProvider>
      </ResourceProvider>
    );
  }
  return (
    <ErrorBoundary what="screen" resetKey={dataKey}>
      {content}
      <OfflineBanner floating />
      <ScreenUpdate />
    </ErrorBoundary>
  );
}

function WaitingScreen({ name, error }: { name?: string; error?: string }) {
  const { active, instances } = useInstanceState();
  return (
    <main className={styles.waiting}>
      <h1 className={styles.label}>Screen</h1>
      {name && (
        <p className={styles.name} translate="no">
          {name}
        </p>
      )}
      <p className={styles.hint} role="status">
        {error
          ? `This screen could not register: ${error} Trying again…`
          : 'Not linked. An operator links it in Universam: Screens → Manage Screens, by this name.'}
      </p>
      {instances.length > 1 && <p className={styles.hint}>Connected to {active.name}</p>}
      <InstancePicker legend="Connect to" className={styles.instances} />
    </main>
  );
}

export default ScreenApp;
