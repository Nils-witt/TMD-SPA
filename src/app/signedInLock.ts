import { useEffect } from 'react';

// Held, shared, by every tab a user is signed in in, so a screen (/screen) of
// the same browser does not reload them for an update (screen/ScreenUpdate).
export const signedInLock = 'universam.signedIn';

export function useSignedInLock(signedIn: boolean) {
  useEffect(() => {
    if (!signedIn || !('locks' in navigator)) return;
    const waiting = new AbortController();
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    navigator.locks
      .request(signedInLock, { mode: 'shared', signal: waiting.signal }, () => held)
      .catch(() => {
        // Signed out before it was granted.
      });
    return () => {
      release();
      waiting.abort();
    };
  }, [signedIn]);
}
