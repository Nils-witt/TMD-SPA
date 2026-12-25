import { closeOffline } from '@/api/offlineStore';
import { endSession } from '@/auth/session';

// Puts the browser back to where it was before the app's first start: no
// service worker, no caches, no IndexedDB, no local or session storage. For
// a device that misbehaves, or that is handed on. Each step goes on when the
// one before fails, so a broken part does not keep the others.
//
// The session is signed out with it: the API session is ended first while
// the token is still there (refused offline, it then ends by idling), and the
// tokens go with sessionStorage.

// The user's, and the screen's (/screen).
const offlineDatabases = ['universam-offline', 'universam-offline-screen'];

function deleteDatabase(name: string): Promise<void> {
  return new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    // Another tab holds it open; deleted once it closes.
    req.onblocked = () => resolve();
  });
}

async function databaseNames(): Promise<string[]> {
  try {
    // Missing in older browsers.
    const all = typeof indexedDB.databases === 'function' ? await indexedDB.databases() : [];
    const names = all.flatMap((d) => (d.name ? [d.name] : []));
    return [...new Set([...names, ...offlineDatabases])];
  } catch {
    return offlineDatabases;
  }
}

async function step(f: () => Promise<unknown>) {
  try {
    await f();
  } catch (err) {
    console.warn('App reset', err);
  }
}

export async function resetApp(): Promise<void> {
  await step(endSession);
  await step(async () => {
    if (!('serviceWorker' in navigator)) return;
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.map((r) => r.unregister()));
  });
  await step(async () => {
    if (typeof caches === 'undefined') return;
    await Promise.all((await caches.keys()).map((name) => caches.delete(name)));
  });
  await step(async () => {
    if (typeof indexedDB === 'undefined') return;
    await closeOffline();
    await Promise.all((await databaseNames()).map(deleteDatabase));
  });
  await step(async () => {
    localStorage.clear();
    sessionStorage.clear();
  });
  // A fresh start: the page still runs the old state in memory, and a reload
  // of /m or a deep link would bring that path back.
  window.location.replace('/');
}
