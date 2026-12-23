import { cloudInstance, instanceState } from './instanceSwitch';

// The offline pass: a token signed by the cloud that only the local caches
// accept, for reading, for a day. An access token cannot be renewed without
// the identity provider, so the app gets a pass while online and renews it.
// It is kept per browser, as the app may be opened anew in the vehicle.

type StoredPass = {
  pass: string;
  expires_at: string;
  // Whose it is, and when this browser got it.
  username: string;
  received: number;
};

const passKey = 'universam.offlinePass';

const renewAfter = 60 * 60_000;
// Not worth sending right before it expires.
const expiryMargin = 30_000;
const passTimeout = 10_000;

let memory: StoredPass | null = null;

function read(): StoredPass | null {
  try {
    const raw = localStorage.getItem(passKey);
    return raw ? (JSON.parse(raw) as StoredPass) : null;
  } catch {
    return memory;
  }
}

const valid = (p: StoredPass | null, now: number): p is StoredPass =>
  p !== null && Date.parse(p.expires_at) - now > expiryMargin;

export function currentPass(now = Date.now()): string | null {
  const p = read();
  return valid(p, now) ? p.pass : null;
}

export function forgetPass() {
  memory = null;
  try {
    localStorage.removeItem(passKey);
  } catch {
    // storage blocked: nothing was stored
  }
}

// Gets a new pass from the cloud when there is a cache to use it at and the
// one kept is another user's or older than an hour. token is the user's
// access token: a pass gets no pass. True when there is a new one.
export async function renewPass(username: string, token: string | null): Promise<boolean> {
  const cloud = cloudInstance();
  if (!token || !cloud || !instanceState().instances.some((i) => i.kind === 'cache')) return false;
  const kept = read();
  const now = Date.now();
  if (valid(kept, now) && kept.username === username && now - kept.received < renewAfter) {
    return false;
  }
  try {
    // Not through client.ts: it goes to the cloud also while at a cache, and
    // its failure does not make the app offline.
    const res = await fetch(`${cloud.urls.api.oidc}/auth/offline-pass`, {
      method: 'POST',
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(passTimeout),
    });
    if (!res.ok) return false;
    const { pass, expires_at } = (await res.json()) as { pass: string; expires_at: string };
    memory = { pass, expires_at, username, received: now };
  } catch {
    // Tried again later; the kept one lasts a day.
    return false;
  }
  try {
    localStorage.setItem(passKey, JSON.stringify(memory));
  } catch {
    // storage blocked: lasts until the reload
  }
  return true;
}
