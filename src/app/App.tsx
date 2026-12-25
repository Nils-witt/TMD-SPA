import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router';
import type { ApiSession, Principal } from '@/api/auth';
import { sessionEndedEvent, unauthorizedEvent } from '@/api/client';
import { onInstanceSwitch, setInstanceSession } from '@/api/instanceSwitch';
import {
  forgetSession,
  rememberChoice,
  type SessionChoice,
  sessionApi,
  sessionStorageKey,
  storedSessionId,
  storeSession,
} from '@/api/sessions';
import { isNetworkError, offline, useOffline } from '@/api/connectivity';
import {
  type AuthMode,
  clearOffline,
  dropTokens,
  identify,
  logout,
  onTokenExpired,
  rememberSession,
  restartSession,
  type SessionStart,
  startSession,
} from '@/auth/session';
import Alert from '@/components/Alert';
import InstancePicker from '@/components/InstancePicker';
import ErrorBoundary from '@/components/ErrorBoundary';
import Spinner from '@/components/Spinner';
import Login from '@/pages/Login';
import ResponsiveShell from '@/responsive/ResponsiveShell';
import { formatDocumentTitle } from './pageTitle';
import { SessionContext } from './session';
import { SessionPage } from './SessionPicker';
import { useSignedInLock } from './signedInLock';
import Shell from './Shell';
import ViewGuard from './ViewGuard';
import UpdatePrompt from './update/UpdatePrompt';

type State =
  | { status: 'loading' }
  | { status: 'unavailable'; error: string }
  | { status: 'signedOut'; error: string | null }
  | {
      status: 'signedIn';
      principal: Principal;
      mode: AuthMode;
      offline?: boolean;
      // Why the user has to choose a function again.
      notice?: string | null;
    };

// Why a session ended, as the API reports it.
const endedNotices: Record<string, string> = {
  idle: 'Your session ended after a time without use. Choose your function again.',
  function_revoked: 'Your user function was changed or removed. Choose a function again.',
  switched: 'The function or scope was switched in another window.',
  admin: 'An administrator ended your session. Choose your function again.',
  logout: 'You logged out in another window. Choose your function again.',
  required: 'Choose the function you work as.',
};

const endedNotice = (reason: string) =>
  endedNotices[reason] ?? 'Your session has ended. Choose your function again.';

// What changed switches the function or scope in every tab: the data shown
// belongs to the old session, so the tab starts over.
function reloadForNewSession() {
  void clearOffline().finally(() => window.location.reload());
}

// What the user worked as at the instance left, to go on as at the next one.
type Resume = { username: string; choice: SessionChoice };

const usernameOf = (p: Principal) => p.username ?? p.sub;

const choiceOf = (s: ApiSession): SessionChoice => ({
  function: s.function.id,
  scope: s.scope.id || null,
});

const sameChoice = (a: SessionChoice, b: SessionChoice) =>
  a.function === b.function && a.scope === b.scope;

// Tabs that change the instance together must not each start a session: the
// later one would end the earlier tab's.
const oneTabAtATime = <T,>(f: () => Promise<T>): Promise<T> =>
  'locks' in navigator ? navigator.locks.request('universam.resume', f) : f();

// Every instance has its own sessions, so at the next one the same choice
// starts a session, or switches the one left there. Refused, the user chooses.
async function resumeSession(s: SessionStart, resume: Resume | null): Promise<SessionStart> {
  if (!resume || s.status !== 'signedIn' || s.offline) return s;
  if (usernameOf(s.principal) !== resume.username) return s;
  const inPlace = (p: Principal) =>
    p.session !== null && sameChoice(choiceOf(p.session), resume.choice);
  if (inPlace(s.principal)) return s;
  return oneTabAtATime(async () => {
    let { principal } = s;
    try {
      // Another tab may have been first.
      if (storedSessionId(principal)) principal = await identify();
      if (inPlace(principal)) return { ...s, principal };
      const started = await (principal.session
        ? sessionApi.switch(resume.choice)
        : sessionApi.start(resume.choice));
      storeSession(principal, started.session.id);
      return { ...s, principal: { ...started.whoami, session: started.session } };
    } catch {
      return { ...s, principal };
    }
  });
}

// How often an offline session checks whether the API answers again.
const recheckInterval = 15_000;
function App() {
  return (
    <>
      <Session />
      <UpdatePrompt />
    </>
  );
}

function Session() {
  const [state, setState] = useState<State>({ status: 'loading' });

  // Counts the instance switches: what an earlier instance still answers is
  // dropped.
  const generation = useRef(0);
  const resume = useRef<Resume | null>(null);

  const load = useCallback((start: () => Promise<SessionStart> = startSession) => {
    const mine = generation.current;
    start()
      .then((s) => resumeSession(s, resume.current))
      .then(
        (s) => {
          if (generation.current === mine) setState(s);
        },
        (err: unknown) => {
          if (generation.current !== mine) return;
          setState({
            status: 'unavailable',
            error: err instanceof Error ? err.message : String(err),
          });
        },
      );
  }, []);

  useEffect(() => load(), [load]);

  const retry = () => {
    setState({ status: 'loading' });
    load();
  };

  const signedIn = state.status === 'signedIn';
  const verified = signedIn && !state.offline;
  const principal = signedIn ? state.principal : null;
  const mode = signedIn ? state.mode : null;
  const offlineNow = useOffline();

  useEffect(() => setInstanceSession(signedIn), [signedIn]);
  useSignedInLock(signedIn);

  // Another instance (the cloud, a local cache): everything below starts over
  // there, in the same function and scope.
  useEffect(
    () =>
      onInstanceSwitch(() => {
        generation.current++;
        if (principal?.session) {
          resume.current = {
            username: usernameOf(principal),
            choice: choiceOf(principal.session),
          };
        }
        setState({ status: 'loading' });
        load(restartSession);
      }),
    [principal, load],
  );

  useEffect(() => {
    if (verified && principal?.session && mode) void rememberSession(principal, mode);
  }, [verified, principal, mode]);

  // The session is per browser: another tab started, switched or ended it.
  useEffect(() => {
    if (!signedIn) return;
    const onStorage = (e: StorageEvent) => {
      if (e.key !== sessionStorageKey() || e.oldValue === e.newValue) return;
      reloadForNewSession();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [signedIn]);

  // The API refused the session (ended, idled, function revoked): choose a
  // function again.
  useEffect(() => {
    if (!signedIn) return;
    const onEnded = (e: Event) => {
      const reason = (e as CustomEvent<string>).detail;
      forgetSession();
      setState((s) =>
        s.status === 'signedIn' && s.principal.session
          ? {
              ...s,
              principal: {
                ...s.principal,
                session: null,
                permissions: { personal: [], functional: [] },
              },
              notice: endedNotice(reason),
            }
          : s,
      );
    };
    window.addEventListener(sessionEndedEvent, onEnded);
    return () => window.removeEventListener(sessionEndedEvent, onEnded);
  }, [signedIn]);

  const chooseSession = useCallback(
    async (c: SessionChoice) => {
      if (state.status !== 'signedIn') return;
      const started = await sessionApi.start(c);
      // The data kept is what the earlier choice could see.
      if (resume.current && !sameChoice(resume.current.choice, c)) await clearOffline();
      resume.current = null;
      storeSession(state.principal, started.session.id);
      rememberChoice(state.principal, c);
      setState({
        ...state,
        principal: { ...started.whoami, session: started.session },
        notice: null,
      });
    },
    [state],
  );

  const switchSession = useCallback(
    async (c: SessionChoice) => {
      if (state.status !== 'signedIn') return;
      const started = await sessionApi.switch(c);
      storeSession(state.principal, started.session.id);
      rememberChoice(state.principal, c);
      reloadForNewSession();
    },
    [state],
  );

  useEffect(() => {
    if (!signedIn) return;
    const mine = generation.current;
    let checking = false;
    const end = (error: string) => {
      // The cached data belongs to the session that ended.
      void clearOffline();
      forgetSession();
      void dropTokens();
      setState({ status: 'signedOut', error });
    };
    // A token may still be renewed (offline it could not be), so the session
    // only ends when starting it again fails.
    const recheck = (error: string) => {
      if (checking) return;
      checking = true;
      startSession()
        .then((s: SessionStart) => {
          if (generation.current !== mine) return;
          if (s.status === 'signedOut') end(error);
          else if (!s.offline) setState(s);
        })
        .catch((err: unknown) => {
          if (generation.current === mine && !isNetworkError(err)) end(error);
        })
        .finally(() => {
          checking = false;
        });
    };
    const unauthorized = () => recheck('Your session has ended. Please log in again.');
    window.addEventListener(unauthorizedEvent, unauthorized);
    const offExpired = onTokenExpired(() => {
      // Renewed by the periodic check once the API answers again.
      if (!offline()) recheck('Your session has expired. Please log in again.');
    });
    const timer =
      state.status === 'signedIn' && (state.offline || offlineNow)
        ? setInterval(
            () => recheck('Your session has ended. Please log in again.'),
            recheckInterval,
          )
        : undefined;
    return () => {
      window.removeEventListener(unauthorizedEvent, unauthorized);
      offExpired();
      clearInterval(timer);
    };
  }, [signedIn, state, offlineNow]);

  const signOut = useCallback(async () => {
    await clearOffline();
    let result: 'redirected' | 'local';
    try {
      result = await logout();
    } catch (err) {
      // Offline the provider cannot end its session; this tab's still ends.
      if (!isNetworkError(err)) throw err;
      forgetSession();
      await dropTokens();
      result = 'local';
    }
    if (result === 'local') setState({ status: 'signedOut', error: null });
  }, []);

  // Once a session runs, the desktop's Shell and the responsive shell set it.
  const screen =
    state.status === 'signedOut'
      ? 'Login'
      : state.status === 'signedIn' && !state.principal.session
        ? 'Choose function'
        : undefined;
  const routed = state.status === 'signedIn' && !!state.principal.session;
  useEffect(() => {
    if (!routed) document.title = formatDocumentTitle(screen);
  }, [routed, screen]);

  const session = useMemo(
    () =>
      state.status === 'signedIn' && state.principal.session
        ? {
            principal: state.principal,
            mode: state.mode,
            session: state.principal.session,
            switchSession,
            logout: signOut,
          }
        : null,
    [state, signOut, switchSession],
  );

  switch (state.status) {
    case 'loading':
      return <Spinner />;
    case 'unavailable':
      return (
        <main className="container">
          <Alert severity="error">Cannot reach the API: {state.error}</Alert>
          <button type="button" className="btn mt" onClick={retry}>
            Retry
          </button>
          <InstancePicker legend="Connect to" className="mt" />
        </main>
      );
    case 'signedOut':
      return (
        <Login
          error={state.error}
          onCertificate={(principal) => setState({ status: 'signedIn', principal, mode: 'proxy' })}
        />
      );
    case 'signedIn':
      if (!session) {
        return (
          <SessionPage
            principal={state.principal}
            notice={state.notice}
            onChoose={chooseSession}
            secondary={{ label: 'Log Out', onClick: () => void signOut() }}
          />
        );
      }
      return (
        <SessionContext value={session}>
          {/* Mounted only now: startSession may have replaced the URL (the
              login's return path), which a router mounted earlier would miss. */}
          <BrowserRouter>
            {/* The last resort, for the menu bar, providers and shells; widgets
                and /m pages have boundaries of their own. */}
            <ErrorBoundary what="app">
              <Routes>
                <Route
                  path="/m/*"
                  element={
                    <ViewGuard view="responsive">
                      <ResponsiveShell />
                    </ViewGuard>
                  }
                />
                <Route
                  path="*"
                  element={
                    <ViewGuard view="desktop">
                      <Shell />
                    </ViewGuard>
                  }
                />
              </Routes>
            </ErrorBoundary>
          </BrowserRouter>
        </SessionContext>
      );
  }
}

export default App;
