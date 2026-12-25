# src/screen

Part of the root `CLAUDE.md` (Layout), kept here so it loads with this directory.

- `screenSession.ts`: the screen's life, outside React. It registers itself (credential and last answer in `localStorage`, per instance; `navigator.locks` lets one window register), asks `/api/v1/screen` on `screens` events, when the stream closes with 4403, and every minute, and ends the link by its own clock while the API does not answer. `dataKey` names the link and its switches: when it changes, the views unmount and `clearOffline()` runs before the next ones mount. Nothing loaded for one link may be shown or stored for another.
- `startScreen.ts` ties the overlay grant (`api/overlayGrant.ts`) to the link, before React hears of a change.
- `LinkedScreen.tsx`: the desktop view's providers without a user: a `SessionContext` with the link's scope and permissions, a `DashboardContext` with the mission and unit sent (its `update` does nothing), no widget windows. `useScreenLink()` gives what was sent; it is null in the normal app.
- `blockChanges.ts` and `.lookOnly` stop everything but scrolling and moving the map. That is for the people at the screen; the API is what refuses changes and other data.
- `ScreenUpdate.tsx` takes a new build by itself, but not while a user is signed in in another tab (`app/signedInLock.ts`), and reloads once after the first visit, so the service worker keeps the map for offline.
