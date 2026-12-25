import { useEffect } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { signedInLock } from '@/app/signedInLock';

const checkEvery = 60 * 60_000;
const retryEvery = 60_000;
const reloadedKey = 'universam.screen.reloaded';

// The page that installed the service worker is not served by it, so nothing
// of its map would be kept for offline. A user's next visit is; a screen may
// stay open for weeks, so it reloads itself, once.
async function reloadForServiceWorker() {
  await navigator.serviceWorker.ready;
  if (navigator.serviceWorker.controller || sessionStorage.getItem(reloadedKey)) return;
  sessionStorage.setItem(reloadedKey, '1');
  location.reload();
}

// Nobody at a screen can choose Reload, so it takes a new build by itself. The
// new service worker reloads every tab of the browser, so it waits while a
// user is signed in in another one, who may have a form open.
function ScreenUpdate() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    // The browser itself only looks when a page loads.
    onRegisteredSW: (_url, registration) => {
      if (!registration) return;
      setInterval(() => void registration.update().catch(() => {}), checkEvery);
      void reloadForServiceWorker().catch(() => {});
    },
  });

  useEffect(() => {
    if (!needRefresh) return;
    const attempt = () => {
      if (!('locks' in navigator)) return void updateServiceWorker();
      void navigator.locks.request(signedInLock, { ifAvailable: true }, async (lock) => {
        if (lock) await updateServiceWorker();
      });
    };
    attempt();
    const timer = setInterval(attempt, retryEvery);
    return () => clearInterval(timer);
  }, [needRefresh, updateServiceWorker]);

  return null;
}

export default ScreenUpdate;
