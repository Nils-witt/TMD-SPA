import type { Attribution } from './auth';
import { ApiError, request, screenRegisterPath } from './client';
import type { MapView } from './maps';
import { useResource } from './resource';

// Screens: wall displays at /screen that registered themselves. An operator
// links one to the scope of their session until an end time and sends it what
// to show. The screen follows none of the operator's later changes.

export type ScreenLayout = { widgets: unknown[] };
export type ScreenSelection = { mission_id: string; unit_id?: string; sent_at: string };
export type ScreenOverlay = { id: string; opacity: number };
export type ScreenMap = MapView & { overlays: ScreenOverlay[]; sent_at: string };

export type ScreenState = {
  layout: ScreenLayout | null;
  selection: ScreenSelection | null;
  map: ScreenMap | null;
};

export type ScreenLink = {
  // An empty ID is the Default scope.
  scope: Attribution;
  linked_at: string;
  expires_at: string;
  patients: boolean;
  messages: boolean;
  state: ScreenState;
};

// What a screen learns about itself.
export type ScreenSelf = {
  id: string;
  name: string;
  link: ScreenLink | null;
  permissions: string[];
};

export type Screen = {
  id: string;
  name: string;
  user_agent: string;
  created_at: string;
  last_seen: string;
  link: (ScreenLink & { linked_by: string }) | null;
};

// The screens waiting for a link and those linked to the session's scope.
export type Screens = { screens: Screen[]; link_max_seconds: number };

const screensPath = '/api/v1/screens';
const screenPath = (id: string) => `${screensPath}/${encodeURIComponent(id)}`;

export const maxSentOverlays = 50;

export type LinkInput = { expires_at: string; patients: boolean; messages: boolean };

// A part left out stays as it is, null clears it.
export type StateInput = {
  layout?: ScreenLayout | null;
  selection?: Omit<ScreenSelection, 'sent_at'> | null;
  map?: Omit<ScreenMap, 'sent_at'> | null;
};

const send = <T>(path: string, method: string, body: unknown) =>
  request<T>(path, { method, body: JSON.stringify(body) });

// The writes need screens.control. A local cache takes them too: its screens
// are its own.
export const screensApi = {
  link: (id: string, input: LinkInput) => send<Screen>(`${screenPath(id)}/link`, 'POST', input),
  update: (id: string, input: Partial<LinkInput>) =>
    send<Screen>(`${screenPath(id)}/link`, 'PATCH', input),
  unlink: (id: string) => request<void>(`${screenPath(id)}/link`, { method: 'DELETE' }),
  send: (id: string, input: StateInput) => send<Screen>(`${screenPath(id)}/state`, 'PATCH', input),
};

// Not kept offline: a screen cannot be controlled then.
export function useScreens(enabled = true) {
  return useResource<Screens>(enabled ? screensPath : null, undefined, { persist: false });
}

// For the screen itself.
export const screenSelfPath = '/api/v1/screen';

export type Registered = { id: string; name: string; credential: string };

export const registerScreen = () =>
  request<Registered>(screenRegisterPath, { method: 'POST' }, { anonymous: true });

export const fetchScreenSelf = () => request<ScreenSelf>(screenSelfPath);

// An API without screens (404), or one that is not to have any.
export const screensUnsupported = (err: unknown) => err instanceof ApiError && err.status === 404;
