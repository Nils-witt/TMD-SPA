import { type ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/symbols.css';
import './index.scss';
import { loadConfig } from './api/client';
import { initInstances } from './api/instanceSwitch';
import { watchEdits } from './api/openEdits';
import { onScreen } from './api/screenMode';
import { mobileBasePath, shouldRedirectToMobile } from './app/mobileRoute';

// Before the session starts, so a login returns to the mobile view.
if (shouldRedirectToMobile()) window.history.replaceState(null, '', mobileBasePath);

const render = (app: ReactNode) =>
  createRoot(document.getElementById('root')!).render(<StrictMode>{app}</StrictMode>);

// A screen has no user: it does not load the app, whose sign-in
// (auth/session.ts) hands a user's tokens to client.ts.
const loading = onScreen()
  ? Promise.all([import('./screen/ScreenApp'), import('./screen/startScreen')]).then(
      ([{ default: ScreenApp }, { startScreen }]) =>
        () => {
          startScreen();
          render(<ScreenApp />);
        },
    )
  : import('./app/App').then(({ default: App }) => () => {
      watchEdits();
      render(<App />);
    });

// The API URL must be known before the session's first request.
void Promise.all([loading, loadConfig()]).then(([start]) => {
  initInstances();
  start();
});
