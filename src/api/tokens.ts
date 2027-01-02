import { ApiError, request } from './client';

// The caller's static tokens (tmd-kit tokenhttp, the same routes in every TMD
// service). They live outside /api/v1 and need a sign-in with Authentik:
// a client certificate or a token gets 403, so a leaked token can't mint
// more.

type TokenBase = {
  id: string;
  name: string;
  // The prefix and last characters, to recognise it; the secret is never
  // returned again.
  hint: string;
  created_at: string;
  // null: never.
  expires_at: string | null;
  last_used_at: string | null;
};

export type ApiToken = TokenBase;

export type McpToken = TokenBase & { scopes: string[] };

// A Name may hold placeholders in braces, e.g. "function:{id}@{scope}".
export type McpScope = { name: string; description: string };

// POST answers the token with its secret, once.
export type Created<T> = T & { token: string };

export type TokenLimits = {
  // How long a new token may be valid; null without a limit.
  max_lifetime_seconds: number | null;
  // The sign-in with Authentik is too long ago to issue one.
  login_required: boolean;
};

export type TokenList<T> = TokenLimits & { tokens: T[] };

// expires_at null: as long as the API allows.
export type TokenInput = { name: string; expires_at: string | null };

export type McpTokenInput = TokenInput & { scopes: string[] };

export const apiTokensPath = '/api/tokens';
export const mcpTokensPath = '/api/mcp-tokens';
export const mcpScopesPath = `${mcpTokensPath}/scopes`;

export const fetchTokens = <T>(path: string) => request<TokenList<T>>(path);

// null: the API runs without MCP (MCP_ENABLED), so its routes answer 404.
const withoutMcp = <T>(load: Promise<T>): Promise<T | null> =>
  load.catch((err: unknown) => {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  });

export const fetchMcpTokens = (path: string) => withoutMcp(fetchTokens<McpToken>(path));
export const fetchMcpScopes = (path: string) =>
  withoutMcp(request<{ scopes: McpScope[] }>(path).then((r) => r.scopes));

const tokenPath = (base: string, id: string) => `${base}/${encodeURIComponent(id)}`;

export const tokensApi = {
  createApi: (input: TokenInput) =>
    request<Created<ApiToken>>(apiTokensPath, { method: 'POST', body: JSON.stringify(input) }),
  createMcp: (input: McpTokenInput) =>
    request<Created<McpToken>>(mcpTokensPath, { method: 'POST', body: JSON.stringify(input) }),
  revokeApi: (id: string) => request<void>(tokenPath(apiTokensPath, id), { method: 'DELETE' }),
  revokeMcp: (id: string) => request<void>(tokenPath(mcpTokensPath, id), { method: 'DELETE' }),
};

// The API's grant to work as a user function, as a session does; its
// placeholders are filled from the caller's session choices.
export const functionScope = 'function:{id}@{scope}';

// The Default scope (id '') is "global" in a grant.
export const functionGrant = (functionId: string, scopeId: string) =>
  `function:${functionId}@${scopeId === '' ? 'global' : scopeId}`;

export const hasPlaceholder = (scope: string) => /\{[^}]*\}/.test(scope);

// As tmd-kit's matcher: each placeholder stands for a value without spaces or
// braces. The API checks again; this only catches typos before sending.
export function grantMatches(scope: string, grant: string): boolean {
  const pattern = scope
    .split(/\{[^}]*\}/)
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('[^\\s{}]+');
  return new RegExp(`^${pattern}$`).test(grant);
}

// Grants typed by hand, separated by commas or white space.
export const parseGrants = (text: string) => text.split(/[\s,]+/).filter((g) => g !== '');

// A date input's day (YYYY-MM-DD) to the end of that day in local time; ''
// is as long as the API allows.
export function endOfDay(day: string): string | null {
  if (day === '') return null;
  const [y = 0, m = 1, d = 1] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 23, 59, 59, 999).toISOString();
}

export const isExpired = (t: Pick<TokenBase, 'expires_at'>, now: number) =>
  t.expires_at !== null && Date.parse(t.expires_at) <= now;

// A date input's value for d's day in local time.
export const localDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// The last day a token issued now may expire at the end of: the one before
// the limit's, whose end is never past it.
export function lastExpiryDay(limits: TokenLimits, now: Date): string | undefined {
  if (limits.max_lifetime_seconds === null) return undefined;
  const limit = new Date(now.getTime() + limits.max_lifetime_seconds * 1000);
  limit.setDate(limit.getDate() - 1);
  return localDay(limit);
}

export function longestLifetime(limits: TokenLimits): string | null {
  if (limits.max_lifetime_seconds === null) return null;
  const days = Math.floor(limits.max_lifetime_seconds / 86400);
  if (days >= 1) return days === 1 ? '1 day' : `${days} days`;
  const hours = Math.max(1, Math.floor(limits.max_lifetime_seconds / 3600));
  return hours === 1 ? '1 hour' : `${hours} hours`;
}
