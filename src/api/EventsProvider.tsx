import { type ReactNode, useEffect, useMemo, useState } from 'react';
import type { AuthMode } from '@/auth/session';
import {
  currentAccessToken,
  currentSessionId,
  onAccessTokenRenewed,
  sessionEndedEvent,
  websocketUrl,
} from './client';
import { setSocketLive } from './connectivity';
import {
  changedPaths,
  eventsPath,
  everything,
  LiveContext,
  replicaTables,
  type ServerEvent,
} from './events';
import { useReplica } from './replica';
import { useResourceCache } from './resource';
import { onScreen } from './screenMode';

const minRetryDelay = 1000;
const maxRetryDelay = 30_000;
// The API closes the stream with it once its session ended (the reason).
const sessionEndedCode = 4403;

// Keeps a WebSocket to the API open while signed in and reloads the shown
// resources and replica scopes (replica.ts) whose entity types changed. With a token, it authenticates with
// its first message and again after each renewal, as a browser cannot send
// the Authorization header on a WebSocket; behind the client certificate
// proxy the upgrade request is authenticated itself. The stream names the
// session (user function and scope), so an open stream keeps it from idling.
function EventsProvider({ mode, children }: { mode: AuthMode; children: ReactNode }) {
  const cache = useResourceCache();
  const replica = useReplica();
  const [live, setLive] = useState(true);

  useEffect(() => {
    let ws: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let delay = minRetryDelay;
    let readyBefore = false;
    let closedBefore = false;
    let stopped = false;

    const sendToken = () => {
      const token = currentAccessToken();
      if (mode !== 'oidc' || !token || ws?.readyState !== WebSocket.OPEN) return;
      ws.send(JSON.stringify({ type: 'auth', token, session: currentSessionId() ?? '' }));
    };

    const connect = () => {
      const session = currentSessionId();
      const path = session ? `${eventsPath}?session=${encodeURIComponent(session)}` : eventsPath;
      const socket = new WebSocket(websocketUrl(path));
      ws = socket;
      socket.onopen = sendToken;
      socket.onmessage = (msg) => {
        let ev: ServerEvent;
        try {
          ev = JSON.parse(msg.data as string) as ServerEvent;
        } catch {
          return;
        }
        if (ev.type === 'ready') {
          setLive(true);
          setSocketLive(true);
          delay = minRetryDelay;
          // Whatever changed while disconnected was not announced, and what
          // failed to load before the first connection is the offline copy.
          if (readyBefore || closedBefore) {
            cache.reloadShown(everything);
            replica.syncShown('all');
          }
          readyBefore = true;
        } else if (ev.type === 'changed') {
          cache.reloadShown(changedPaths(ev.types));
          replica.syncShown(replicaTables(ev.types));
        } else if (ev.type === 'resync') {
          cache.reloadShown(everything);
          replica.syncShown('all');
        }
      };
      // Also after a rejected or expired token (4401): the session renews it
      // or a 401 of the next request shows the login page.
      socket.onclose = (e) => {
        if (ws !== socket || stopped) return;
        if (e.code === sessionEndedCode) {
          window.dispatchEvent(new CustomEvent(sessionEndedEvent, { detail: e.reason || 'ended' }));
          // Unlinked, a screen goes on listening for its next link.
          if (onScreen()) retry = setTimeout(connect, minRetryDelay);
          return;
        }
        closedBefore = true;
        setLive(false);
        setSocketLive(false);
        retry = setTimeout(connect, delay);
        delay = Math.min(delay * 2, maxRetryDelay);
      };
    };

    connect();
    const unsubscribe = onAccessTokenRenewed(sendToken);
    return () => {
      stopped = true;
      // Not offline once signed out: the login page has no stream.
      setSocketLive(true);
      unsubscribe();
      clearTimeout(retry);
      ws?.close();
    };
  }, [cache, replica, mode]);

  const state = useMemo(() => ({ live }), [live]);
  return <LiveContext value={state}>{children}</LiveContext>;
}

export default EventsProvider;
