import { useEffect } from 'react';
import { updateInstances, useInstanceState } from '@/api/instanceSwitch';
import { useInstanceListSync } from '@/api/instances';
import { keepOfflinePass } from '@/auth/session';
import { useSession } from './session';

const passInterval = 10 * 60_000;

// While signed in (mounted in both shells): keeps the list of instances and
// the offline pass in the browser, to have them once the cloud is out of
// reach.
function InstancesSync() {
  const { principal, mode } = useSession();
  const { instances } = useInstanceState();
  useInstanceListSync(updateInstances);

  const username = principal.username ?? principal.sub;
  const caches = instances.some((i) => i.kind === 'cache');
  useEffect(() => {
    if (mode !== 'oidc' || !caches) return;
    const keep = () => void keepOfflinePass(username);
    keep();
    const timer = setInterval(keep, passInterval);
    window.addEventListener('online', keep);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', keep);
    };
  }, [mode, caches, username]);

  return null;
}

export default InstancesSync;
