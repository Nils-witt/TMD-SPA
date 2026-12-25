import {
  offline,
  offlineMessage,
  onCache,
  readOnlyMessage,
  reportNetworkError,
  reportRequestOk,
  screenMessage,
} from './connectivity';
import { getContent, putContent } from './offlineStore';
import { openEdits } from './openEdits';
import { onScreen } from './screenMode';

const trimSlashes = (url: string) => url.replace(/\/+$/, '');

// oidc: the API without client certificates, called with a bearer token.
// mtls: the API behind the reverse proxy that requires a client certificate.
export type ApiTarget = 'oidc' | 'mtls';

// Overridden by loadConfig() before the app renders. Without a separate mTLS
// URL both are the same API, which then accepts either.
const fallbackUrl = trimSlashes(import.meta.env.VITE_API_BASE_URL ?? '');
const baseUrls: Record<ApiTarget, string> = { oidc: fallbackUrl, mtls: fallbackUrl };

// Chosen by the session: mtls once a client certificate authenticated.
let target: ApiTarget = 'oidc';

export function setApiTarget(t: ApiTarget) {
  target = t;
}

export const apiTarget = () => target;

// The services the SPA calls itself: address-serv for address suggestions,
// and the tile server (tileserve-go), whose maps the map widgets draw as
// overlays. Each with the user's token (oidc), or through the mTLS proxy with
// the client certificate (mtls). Empty: no suggestions, no overlays.
export type Service = 'address' | 'tiles';
export type ServiceUrls = Record<ApiTarget, string>;

const noUrls: ServiceUrls = { oidc: '', mtls: '' };

// An mTLS URL left empty is the fallback's when that names the same server,
// else the OIDC one.
export const serviceUrls = (
  oidc?: string | null,
  mtls?: string | null,
  fallback: ServiceUrls = noUrls,
): ServiceUrls => {
  const o = oidc ? trimSlashes(oidc.trim()) : '';
  const m = mtls ? trimSlashes(mtls.trim()) : '';
  return { oidc: o, mtls: m || (o !== '' && o === fallback.oidc ? fallback.mtls : o) };
};

// The admins set the URLs in the API (/api/v1/service-urls, applied by
// applyServiceUrls once signed in); config.json's are the fallback for a
// service the API leaves empty, or an API without them.
const configUrls: Record<Service, ServiceUrls> = { address: noUrls, tiles: noUrls };
const apiUrls: Record<Service, ServiceUrls> = { address: noUrls, tiles: noUrls };

// The origins of one instance of the stack: the cloud or a local cache
// (instances.ts).
export type InstanceUrls = { api: ServiceUrls } & Record<Service, ServiceUrls>;

// The instance requests go to instead of config.json's; null for that one.
// Its three services switch together: a cache's data belongs with its own
// address directory and maps, and the cloud's may be out of reach.
let instance: { urls: InstanceUrls; cache: boolean } | null = null;

// Ends what still waits for the instance left, so its late answers neither
// show nor count as this one's.
let instanceRequests = new AbortController();

const effectiveUrls = (s: Service): ServiceUrls => {
  // The service URLs a cache serves are the cloud's.
  if (instance?.cache) return instance.urls[s];
  if (apiUrls[s].oidc !== '' || apiUrls[s].mtls !== '') return apiUrls[s];
  return instance?.urls[s] ?? configUrls[s];
};

const sameUrls = (a: ServiceUrls, b: ServiceUrls) => a.oidc === b.oidc && a.mtls === b.mtls;

export function setInstanceUrls(next: { urls: InstanceUrls; cache: boolean } | null) {
  changeServiceUrls(() => {
    instance = next;
  });
}

export function abortInstanceRequests() {
  instanceRequests.abort();
  instanceRequests = new AbortController();
}

// config.json's origins.
export const homeUrls = (): InstanceUrls => ({ api: { ...baseUrls }, ...configUrls });

// Notified when a service URL changes; serviceUrlsVersion counts the changes,
// for useSyncExternalStore.
const serviceUrlListeners = new Set<() => void>();
let urlsVersion = 0;

export function subscribeServiceUrls(listener: () => void): () => void {
  serviceUrlListeners.add(listener);
  return () => serviceUrlListeners.delete(listener);
}

export const serviceUrlsVersion = () => urlsVersion;

function changeServiceUrls(change: () => void) {
  const before = { address: effectiveUrls('address'), tiles: effectiveUrls('tiles') };
  change();
  if (
    sameUrls(before.address, effectiveUrls('address')) &&
    sameUrls(before.tiles, effectiveUrls('tiles'))
  ) {
    return;
  }
  urlsVersion++;
  serviceUrlListeners.forEach((l) => l());
}

const setServiceUrls = (store: Record<Service, ServiceUrls>, s: Service, next: ServiceUrls) =>
  changeServiceUrls(() => {
    store[s] = next;
  });

// The URLs of GET /api/v1/service-urls; undefined (not loaded, an older API)
// leaves config.json's.
export type ServiceUrlSettings = {
  address_url: string;
  mtls_address_url: string;
  tiles_url: string;
  mtls_tiles_url: string;
};

export function applyServiceUrls(u: ServiceUrlSettings | undefined) {
  setServiceUrls(
    apiUrls,
    'address',
    u ? serviceUrls(u.address_url, u.mtls_address_url, configUrls.address) : noUrls,
  );
  setServiceUrls(
    apiUrls,
    'tiles',
    u ? serviceUrls(u.tiles_url, u.mtls_tiles_url, configUrls.tiles) : noUrls,
  );
}

const serviceUrl = (s: Service, path: string, t: ApiTarget): string | null => {
  const base = effectiveUrls(s)[t];
  return base === '' ? null : `${base}${path}`;
};

type RuntimeConfig = {
  // Origin of the API (TMD-API) for OIDC login. Empty or missing: keep
  // VITE_API_BASE_URL.
  apiBaseUrl?: string;
  // Origin that requires a client certificate. Empty or missing: apiBaseUrl.
  mtlsApiBaseUrl?: string;
  // address-serv's origin for OIDC sessions. Empty or missing: no address
  // suggestions.
  addressBaseUrl?: string;
  // address-serv behind the mTLS proxy, for client certificate sessions.
  // Empty or missing: addressBaseUrl.
  mtlsAddressBaseUrl?: string;
  // The tile server's origin for OIDC sessions. Empty or missing: no map
  // overlays.
  tilesBaseUrl?: string;
  // The tile server behind the mTLS proxy, for client certificate sessions.
  // Empty or missing: tilesBaseUrl.
  mtlsTilesBaseUrl?: string;
};

// config.json is mounted into the container at runtime, so one image can
// serve any API without a rebuild.
export async function loadConfig(): Promise<void> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}config.json`, { cache: 'no-store' });
    if (!res.ok) {
      return;
    }
    const config = (await res.json()) as RuntimeConfig;
    if (config.apiBaseUrl) {
      baseUrls.oidc = trimSlashes(config.apiBaseUrl);
    }
    baseUrls.mtls = config.mtlsApiBaseUrl ? trimSlashes(config.mtlsApiBaseUrl) : baseUrls.oidc;
    setAddressBaseUrls(config.addressBaseUrl, config.mtlsAddressBaseUrl);
    setTilesBaseUrls(config.tilesBaseUrl, config.mtlsTilesBaseUrl);
  } catch (err) {
    console.warn('config.json not loaded, using the build-time API URL', err);
  }
}

export const apiUrl = (path: string, t: ApiTarget = target) =>
  `${(instance?.urls.api ?? baseUrls)[t]}${path}`;

// config.json's URLs. Exported for tests; loadConfig sets them.
export function setAddressBaseUrls(oidc?: string, mtls?: string) {
  setServiceUrls(configUrls, 'address', serviceUrls(oidc, mtls));
}

export function setTilesBaseUrls(oidc?: string, mtls?: string) {
  setServiceUrls(configUrls, 'tiles', serviceUrls(oidc, mtls));
}

// The address-serv URL of path for the session's target, null when none is
// configured, and on a screen, whose credential address-serv does not know.
export const addressUrl = (path: string, t: ApiTarget = target) =>
  onScreen() ? null : serviceUrl('address', path, t);

// The tile server URL of path for the session's target, null when none is
// configured.
export const tilesUrl = (path: string, t: ApiTarget = target) => serviceUrl('tiles', path, t);

// The API URL is empty when the SPA and the API share an origin.
export function websocketUrl(path: string): string {
  const url = new URL(apiUrl(path), window.location.href);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url.href;
}

// Dispatched on window on a 401 to an authenticated request: the app shows
// the login page again.
export const unauthorizedEvent = 'universam:unauthorized';

// Set by the session once logged in through OIDC; null for proxy (client
// certificate) auth, which sends no token.
let accessToken: () => string | null = () => null;

export function setAccessTokenSource(source: () => string | null) {
  accessToken = source;
}

export const currentAccessToken = () => accessToken();

// The session (user function and scope) requests work in: sent in
// sessionHeader on every request. Set by auth/session.ts.
export const sessionHeader = 'X-Session-ID';

let sessionId: () => string | null = () => null;

export function setSessionIdSource(source: () => string | null) {
  sessionId = source;
}

export const currentSessionId = () => sessionId();

// Dispatched on window when the API refuses a request because its session
// ended or none was named; detail is the reason (sessionProblem).
export const sessionEndedEvent = 'universam:session-ended';

export const sessionRequiredType = 'urn:universam:problem:session-required';
export const sessionEndedType = 'urn:universam:problem:session-ended';

// Set by the session: renews an expired token before a request is sent.
let refreshToken: () => Promise<void> = () => Promise.resolve();

export function setTokenRefresh(refresh: () => Promise<void>) {
  refreshToken = refresh;
}

const tokenListeners = new Set<() => void>();

// The session calls accessTokenRenewed after each renewal, so the event
// stream (api/events.ts) can hand the API the new token before the old one
// expires.
export function onAccessTokenRenewed(listener: () => void): () => void {
  tokenListeners.add(listener);
  return () => {
    tokenListeners.delete(listener);
  };
}

export function accessTokenRenewed() {
  tokenListeners.forEach((l) => l());
}

// The token for the other services, and its renewal. A user's is their access
// token; a screen's credential is for the API only, so there it is another
// one (overlayGrant.ts) or none.
type ServiceToken = { current: () => string | null; refresh: () => Promise<void> };

let serviceToken: ServiceToken | null = null;

export function setServiceToken(t: ServiceToken) {
  serviceToken = t;
}

const noServiceToken: ServiceToken = { current: () => null, refresh: () => Promise.resolve() };

const tokenForServices = (): ServiceToken =>
  serviceToken ??
  (onScreen() ? noServiceToken : { current: () => accessToken(), refresh: () => refreshToken() });

// For requests the app does not make through request(), such as the map's
// tile loads: the token, if there is one.
export function authHeaders(): Record<string, string> {
  const token = tokenForServices().current();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// authHeaders, after renewing an expired token as request() does.
export async function freshAuthHeaders(): Promise<Record<string, string>> {
  await tokenForServices().refresh();
  return authHeaders();
}

export class ApiError extends Error {
  readonly status: number;
  // The problem type (RFC 9457) and, for a session that ended, why.
  readonly type?: string;
  readonly reason?: string;

  constructor(status: number, message: string, type?: string, reason?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.type = type;
    this.reason = reason;
  }
}

// Why the session of a refused request is no longer usable: the end reason,
// 'required' without a session, null for any other error.
export function sessionProblem(err: unknown): string | null {
  if (!(err instanceof ApiError) || err.status !== 403) return null;
  if (err.type === sessionRequiredType) return 'required';
  if (err.type === sessionEndedType) return err.reason ?? 'ended';
  return null;
}

type RequestOptions = {
  // Neither sends the token nor reports a 401: for public endpoints and for
  // probing whether the client certificate alone authenticates.
  anonymous?: boolean;
  // Overrides the session's choice, for probing the mTLS API.
  target?: ApiTarget;
  // Milliseconds until the request is given up; 0 for none.
  timeout?: number;
};

// An API that accepts the connection but never answers would otherwise leave
// the app online with a spinner. Uploads and downloads take as long as they
// take.
export const requestTimeout = 30_000;

const withTimeout = (signals: (AbortSignal | null | undefined)[], ms: number) =>
  AbortSignal.any([
    ...signals.filter((s) => s !== null && s !== undefined),
    ...(ms > 0 ? [AbortSignal.timeout(ms)] : []),
  ]);

// Every instance has its own sessions and screens, so these are the changes a
// read-only cache takes.
const isInstancePath = (path: string) => /^\/api\/v1\/(sessions|screens)(\/|$)/.test(path);

export const screenRegisterPath = '/api/v1/screens/register';

// Why a change is refused here, null if it may be sent. The UI disables
// changes; this catches any it missed.
function refusal(path: string): string | null {
  // A screen's only change, also what it retries while the API is away.
  if (onScreen()) return path === screenRegisterPath ? null : screenMessage;
  if (offline()) return offlineMessage;
  return onCache() && !isInstancePath(path) ? readOnlyMessage : null;
}

async function send(
  path: string,
  init: RequestInit | undefined,
  { anonymous = false, target: requestTarget, timeout = 0 }: RequestOptions,
): Promise<Response> {
  // A FormData body sets its own multipart content type, with the boundary.
  const json = init?.body !== undefined && !(init.body instanceof FormData);
  const method = (init?.method ?? 'GET').toUpperCase();
  const refused = method === 'GET' || method === 'HEAD' ? null : refusal(path);
  if (refused !== null) throw new ApiError(0, refused);
  // Taken before the token renewal: a switch meanwhile ends this request.
  const switched = instanceRequests.signal;
  if (!anonymous) await refreshToken();
  switched.throwIfAborted();
  const token = anonymous ? null : accessToken();
  const session = anonymous ? null : sessionId();
  let res: Response;
  try {
    res = await fetch(apiUrl(path, requestTarget), {
      ...init,
      signal: withTimeout([init?.signal, switched], timeout),
      // Lets the browser present a TLS client certificate to the API's origin.
      credentials: 'include',
      headers: {
        Accept: 'application/json, application/problem+json',
        ...(json && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(session && { [sessionHeader]: session }),
        ...init?.headers,
      },
    });
  } catch (err) {
    // fetch rejects without an answer: the API or the network is down, or
    // it did not answer in time (TimeoutError). AbortError is the caller's.
    if (!(err instanceof DOMException && err.name === 'AbortError')) reportNetworkError();
    throw err;
  }
  reportRequestOk();
  if (res.status === 401 && !anonymous) {
    window.dispatchEvent(new Event(unauthorizedEvent));
  }
  if (!res.ok) {
    const err = await apiError(res, init?.method ?? 'GET', path);
    const problem = sessionProblem(err);
    if (problem && !anonymous) {
      window.dispatchEvent(new CustomEvent(sessionEndedEvent, { detail: problem }));
    }
    throw err;
  }
  if (method !== 'GET' && method !== 'HEAD') openEdits.saved();
  return res;
}

export async function request<T>(
  path: string,
  init?: RequestInit,
  options: RequestOptions = {},
): Promise<T> {
  const timeout = options.timeout ?? (init?.body instanceof FormData ? 0 : requestTimeout);
  const res = await send(path, init, { ...options, timeout });
  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

// For content that needs the token, so a plain link or <img src> cannot load
// it.
export async function requestBlob(
  path: string,
  signal?: AbortSignal,
  init?: RequestInit,
): Promise<Blob> {
  const res = await send(path, { ...init, signal, headers: { Accept: '*/*' } }, {});
  return res.blob();
}

// requestBlob for GETs of content that does not change (file contents,
// report PDFs), kept for offline reading. Without an answer from the API the
// cached copy is returned, if there is one.
export async function requestCachedBlob(path: string, signal?: AbortSignal): Promise<Blob> {
  if (offline()) {
    const cached = await getContent(path);
    if (cached) return cached;
  }
  let blob: Blob;
  try {
    blob = await requestBlob(path, signal);
  } catch (err) {
    if (err instanceof ApiError || signal?.aborted) throw err;
    const cached = await getContent(path);
    if (cached) return cached;
    throw err;
  }
  void putContent(path, blob);
  return blob;
}

type ProblemBody = {
  detail?: string;
  title?: string;
  error?: string;
  type?: string;
  reason?: string;
};

// The API answers errors as RFC 9457 problem details.
async function apiError(res: Response, method: string, path: string): Promise<ApiError> {
  const text = await res.text();
  let body: ProblemBody | null = null;
  try {
    body = JSON.parse(text) as ProblemBody;
  } catch {
    // not JSON
  }
  const message =
    body?.detail || body?.error || body?.title || `${method} ${path}: ${res.status} ${text}`;
  return new ApiError(res.status, message, body?.type, body?.reason);
}

export async function errorMessage(res: Response, method: string, path: string): Promise<string> {
  return (await apiError(res, method, path)).message;
}
