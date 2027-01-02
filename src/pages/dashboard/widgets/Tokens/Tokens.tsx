import { type FormEvent, useId, useState } from 'react';
import { useReadOnly } from '@/api/connectivity';
import { useResource } from '@/api/resource';
import { choicesPath, fetchChoices, type SessionChoices } from '@/api/sessions';
import {
  type ApiToken,
  apiTokensPath,
  endOfDay,
  fetchMcpScopes,
  fetchMcpTokens,
  fetchTokens,
  functionGrant,
  functionScope,
  grantMatches,
  hasPlaceholder,
  isExpired,
  lastExpiryDay,
  localDay,
  longestLifetime,
  type McpScope,
  mcpScopesPath,
  type McpToken,
  mcpTokensPath,
  parseGrants,
  type TokenLimits,
  type TokenList,
  tokensApi,
} from '@/api/tokens';
import { useSession } from '@/app/session';
import { login } from '@/auth/session';
import ConfirmDialog from '@/components/ConfirmDialog';
import {
  FieldRow,
  FormActions,
  FormError,
  Section,
  SectionHeading,
  SectionText,
  WidgetForm,
} from '@/components/form';
import { CopyIcon, DeleteIcon } from '@/components/icons';
import Spinner from '@/components/Spinner';
import { scopeOptionLabel } from '@/data/selectedScope';
import { formatTime } from '../shared/logbookEntries';
import styles from '../shared/CatalogManager.module.scss';
import own from './Tokens.module.scss';

type Kind = 'api' | 'mcp';

const fetchApiTokens = (path: string) => fetchTokens<ApiToken>(path);

// Until the list is there, which brings the real ones.
const noLimits: TokenLimits = { max_lifetime_seconds: null, login_required: false };

// Token metadata stays off the device: persist false.
const online = { persist: false } as const;

// The caller's static API and MCP tokens (tmd-kit's token routes). The API
// lets only an Authentik sign-in manage them, so a client certificate
// session gets a notice instead of a 403.
function TokensWidget() {
  const { mode } = useSession();
  if (mode !== 'oidc') {
    return (
      <SectionText>
        <span className="muted">
          Tokens are managed after signing in with Authentik; a client certificate cannot issue
          them.
        </span>
      </SectionText>
    );
  }
  return <TokenLists />;
}

function TokenLists() {
  const readOnly = useReadOnly();
  const apiTokens = useResource<TokenList<ApiToken>>(apiTokensPath, fetchApiTokens, online);
  const mcpTokens = useResource<TokenList<McpToken> | null>(mcpTokensPath, fetchMcpTokens, online);
  const [creating, setCreating] = useState<Kind | null>(null);
  const [created, setCreated] = useState<{ name: string; secret: string } | null>(null);
  const [revoking, setRevoking] = useState<{ kind: Kind; token: ApiToken } | null>(null);
  // Fixed when the widget renders, so a list does not change while open.
  const [now] = useState(Date.now);
  const mcpEnabled = mcpTokens.data !== null;

  const reload = (kind: Kind) => (kind === 'api' ? apiTokens.reload() : mcpTokens.reload());

  return (
    <div>
      <SectionText>
        <span className="muted">
          Long-lived tokens for scripts (API tokens) and MCP clients such as Claude Desktop (MCP
          tokens). Each acts as you; an MCP token only with the scopes you give it. A token cannot
          be changed: revoke it and issue a new one.
        </span>
      </SectionText>
      {created && <SecretNotice {...created} onDone={() => setCreated(null)} />}

      <SectionHeading>API tokens</SectionHeading>
      <TokenTable
        tokens={apiTokens.data?.tokens}
        error={apiTokens.error}
        now={now}
        readOnly={readOnly}
        onRetry={() => void apiTokens.reload()}
        onRevoke={(token) => setRevoking({ kind: 'api', token })}
      />
      {creating !== 'api' && !readOnly && (
        <div className="mt">
          <button type="button" className="btn" onClick={() => setCreating('api')}>
            New API Token
          </button>
        </div>
      )}
      {creating === 'api' && (
        <TokenForm
          kind="api"
          limits={apiTokens.data ?? noLimits}
          onRefused={() => void apiTokens.reload()}
          onCreated={(name, secret) => {
            setCreating(null);
            setCreated({ name, secret });
            void apiTokens.reload();
          }}
          onCancel={() => setCreating(null)}
        />
      )}

      <SectionHeading className="mt">MCP tokens</SectionHeading>
      {mcpEnabled ? (
        <>
          <TokenTable
            tokens={mcpTokens.data?.tokens}
            error={mcpTokens.error}
            now={now}
            readOnly={readOnly}
            mcp
            onRetry={() => void mcpTokens.reload()}
            onRevoke={(token) => setRevoking({ kind: 'mcp', token })}
          />
          {creating !== 'mcp' && !readOnly && (
            <div className="mt">
              <button type="button" className="btn" onClick={() => setCreating('mcp')}>
                New MCP Token
              </button>
            </div>
          )}
          {creating === 'mcp' && (
            <TokenForm
              kind="mcp"
              limits={mcpTokens.data ?? noLimits}
              onRefused={() => void mcpTokens.reload()}
              onCreated={(name, secret) => {
                setCreating(null);
                setCreated({ name, secret });
                void mcpTokens.reload();
              }}
              onCancel={() => setCreating(null)}
            />
          )}
        </>
      ) : (
        <SectionText>
          <span className="muted">This API runs without MCP.</span>
        </SectionText>
      )}

      {revoking && (
        <ConfirmDialog
          title="Revoke token"
          message={
            <>
              <SectionText>Revoke the token “{revoking.token.name}”?</SectionText>
              <SectionText>Whatever uses it is refused from then on.</SectionText>
            </>
          }
          confirmLabel="Revoke"
          onConfirm={async () => {
            const { kind, token } = revoking;
            await (kind === 'api' ? tokensApi.revokeApi(token.id) : tokensApi.revokeMcp(token.id));
            setRevoking(null);
            await reload(kind);
          }}
          onCancel={() => setRevoking(null)}
        />
      )}
    </div>
  );
}

type TokenTableProps = {
  tokens: readonly (ApiToken | McpToken)[] | null | undefined;
  error: string | null;
  now: number;
  readOnly: boolean;
  mcp?: boolean;
  onRetry: () => void;
  onRevoke: (token: ApiToken) => void;
};

function TokenTable({
  tokens,
  error,
  now,
  readOnly,
  mcp = false,
  onRetry,
  onRevoke,
}: TokenTableProps) {
  if (tokens === undefined && error === null) return <Spinner compact />;
  const rows = (tokens ?? []).toSorted((a, b) => b.created_at.localeCompare(a.created_at));
  const columns = mcp ? 6 : 5;
  return (
    <>
      <div className={`${styles.tableWrap} mt`}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Name</th>
              <th>Token</th>
              {mcp && <th>Scopes</th>}
              <th>Expires</th>
              <th>Last used</th>
              <th>
                <span className={styles.hidden}>Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={columns} className="muted">
                  No tokens yet.
                </td>
              </tr>
            )}
            {rows.map((t) => (
              <tr key={t.id}>
                <td>
                  {t.name}
                  <div className={styles.meta}>Issued {formatTime(t.created_at)}</div>
                </td>
                <td>
                  <code className={styles.dimmed} translate="no">
                    {t.hint}
                  </code>
                </td>
                {mcp && (
                  <td>
                    {'scopes' in t && t.scopes.length > 0 ? (
                      t.scopes.join(', ')
                    ) : (
                      <span className="muted">None</span>
                    )}
                  </td>
                )}
                <td className={styles.meta}>
                  {t.expires_at === null ? (
                    'Never'
                  ) : isExpired(t, now) ? (
                    <>Expired {formatTime(t.expires_at)}</>
                  ) : (
                    formatTime(t.expires_at)
                  )}
                </td>
                <td className={styles.meta}>
                  {t.last_used_at === null ? 'Never' : formatTime(t.last_used_at)}
                </td>
                <td className={styles.actions}>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Revoke ${t.name}`}
                    title="Revoke"
                    disabled={readOnly}
                    onClick={() => onRevoke(t)}
                  >
                    <DeleteIcon />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Closing it tries again. */}
      <FormError error={error} onClose={onRetry} />
    </>
  );
}

// The secret is in no list: the API returns it once, with the POST.
function SecretNotice({
  name,
  secret,
  onDone,
}: {
  name: string;
  secret: string;
  onDone: () => void;
}) {
  const id = useId();
  const [copied, setCopied] = useState<boolean | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(secret);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <WidgetForm
      onSubmit={(e) => {
        e.preventDefault();
        onDone();
      }}
    >
      <Section legend={`Token “${name}”`}>
        <SectionText>Copy it now: it is not shown again.</SectionText>
        <FieldRow id={id} label="Token">
          <span className="row grow">
            <input
              id={id}
              className="grow"
              value={secret}
              readOnly
              spellCheck={false}
              autoComplete="off"
              onFocus={(e) => e.currentTarget.select()}
            />
            <button
              type="button"
              className="icon-btn"
              aria-label="Copy token"
              title="Copy"
              onClick={() => void copy()}
            >
              <CopyIcon />
            </button>
          </span>
        </FieldRow>
        <span aria-live="polite" className="muted">
          {copied === true && 'Copied.'}
          {copied === false && 'Copying failed; select the token and copy it.'}
        </span>
      </Section>
      <FormActions submitLabel="Done" />
    </WidgetForm>
  );
}

// The API issues tokens only soon after a sign-in with Authentik, so a stolen
// access token cannot be turned into a lasting one.
function SignInAgain({ onCancel }: { onCancel: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const signIn = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      // Leaves the page on success.
      await login({ fresh: true });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };
  return (
    <WidgetForm onSubmit={(e) => void signIn(e)}>
      <SectionText>
        Your sign-in is too long ago to issue a token. Sign in again, then issue it.
      </SectionText>
      <FormActions
        submitLabel="Sign In Again"
        busy={busy}
        onDiscard={onCancel}
        discardLabel="Cancel"
      />
      <FormError error={error} onClose={() => setError(null)} />
    </WidgetForm>
  );
}

type TokenFormProps = {
  kind: Kind;
  limits: TokenLimits;
  // The limits may have changed: the sign-in grows too old while this is open.
  onRefused: () => void;
  onCreated: (name: string, secret: string) => void;
  onCancel: () => void;
};

function TokenForm(props: TokenFormProps) {
  if (props.limits.login_required) return <SignInAgain onCancel={props.onCancel} />;
  return <IssueForm {...props} />;
}

function IssueForm({ kind, limits, onRefused, onCreated, onCancel }: TokenFormProps) {
  const [name, setName] = useState('');
  const [expires, setExpires] = useState('');
  const [scopes, setScopes] = useState<ReadonlySet<string>>(new Set());
  const [fn, setFn] = useState('');
  const [fnScope, setFnScope] = useState('');
  const [extra, setExtra] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const mcp = kind === 'mcp';
  const catalog = useResource<McpScope[] | null>(
    mcp ? mcpScopesPath : null,
    fetchMcpScopes,
    online,
  );
  const choices = useResource<SessionChoices>(mcp ? choicesPath : null, fetchChoices, online);
  // Never the admin group's All permissions function.
  const functions = (choices.data?.functions ?? []).filter((f) => f.id !== 'all');
  const offered = catalog.data ?? [];
  const plain = offered.filter((s) => !hasPlaceholder(s.name));
  const templates = offered.filter((s) => hasPlaceholder(s.name) && s.name !== functionScope);
  const offersFunction = offered.some((s) => s.name === functionScope);
  const typed = parseGrants(extra);
  const unknown = typed.filter((g) => !offered.some((s) => grantMatches(s.name, g)));
  // A token expiring before today would be useless; fixed while the form is open.
  const [opened] = useState(() => new Date());
  const today = localDay(opened);
  const lastDay = lastExpiryDay(limits, opened);
  const longest = longestLifetime(limits);

  const grants = () => [...scopes, ...(fn === '' ? [] : [functionGrant(fn, fnScope)]), ...typed];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const input = { name: name.trim(), expires_at: endOfDay(expires) };
    try {
      const res = mcp
        ? await tokensApi.createMcp({ ...input, scopes: grants() })
        : await tokensApi.createApi(input);
      onCreated(res.name, res.token);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
      onRefused();
    }
  };

  const toggle = (scope: string, on: boolean) =>
    setScopes((prev) => {
      const next = new Set(prev);
      if (on) next.add(scope);
      else next.delete(scope);
      return next;
    });

  const hasGrant = scopes.size > 0 || fn !== '' || typed.length > 0;

  return (
    <WidgetForm onSubmit={(e) => void submit(e)}>
      <Section legend={mcp ? 'New MCP token' : 'New API token'}>
        <FieldRow id={`${id}-name`} label="Name" marked>
          <input
            id={`${id}-name`}
            className="grow"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={mcp ? 'Claude Desktop…' : 'Export script…'}
            autoComplete="off"
            required
          />
        </FieldRow>
        <FieldRow id={`${id}-expires`} label="Expires">
          <input
            id={`${id}-expires`}
            type="date"
            min={today}
            max={lastDay}
            disabled={lastDay !== undefined && lastDay < today}
            value={expires}
            onChange={(e) => setExpires(e.target.value)}
          />
        </FieldRow>
        {expires === '' && (
          <SectionText>
            <span className="muted">
              {longest === null
                ? 'Without a date it works until revoked.'
                : `Without a date it works for ${longest}, the longest allowed.`}
            </span>
          </SectionText>
        )}
        {!mcp && (
          <SectionText>
            <span className="muted">
              It acts as you on every API route, with your permissions; a session (X-Session-ID)
              adds a user function&apos;s.
            </span>
          </SectionText>
        )}
      </Section>
      {mcp && (
        <Section legend="Scopes">
          <SectionText>
            <span className="muted">
              On each request the token gets only those of these you still hold.
            </span>
          </SectionText>
          {catalog.data === undefined && catalog.error === null ? (
            <Spinner compact />
          ) : (
            <ul className={own.scopes}>
              {plain.map((s) => (
                <li key={s.name}>
                  <label>
                    <input
                      type="checkbox"
                      checked={scopes.has(s.name)}
                      onChange={(e) => toggle(s.name, e.target.checked)}
                    />{' '}
                    <code translate="no">{s.name}</code>
                    {s.description && <span className="muted"> · {s.description}</span>}
                  </label>
                </li>
              ))}
            </ul>
          )}
          {offersFunction && (
            <>
              <FieldRow id={`${id}-fn`} label="User function">
                <select id={`${id}-fn`} value={fn} onChange={(e) => setFn(e.target.value)}>
                  <option value="">None</option>
                  {functions.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </FieldRow>
              {fn !== '' && (
                <FieldRow id={`${id}-scope`} label="Mission scope">
                  <select
                    id={`${id}-scope`}
                    value={fnScope}
                    onChange={(e) => setFnScope(e.target.value)}
                  >
                    {(choices.data?.scopes ?? [{ id: '', name: 'Default' }]).map((s) => (
                      <option key={s.id} value={s.id}>
                        {scopeOptionLabel(s)}
                      </option>
                    ))}
                  </select>
                </FieldRow>
              )}
            </>
          )}
          {templates.length > 0 && (
            <>
              <FieldRow id={`${id}-extra`} label="Further grants">
                <input
                  id={`${id}-extra`}
                  className="grow"
                  value={extra}
                  onChange={(e) => setExtra(e.target.value)}
                  placeholder={templates.map((s) => s.name).join(', ')}
                  spellCheck={false}
                  autoComplete="off"
                />
              </FieldRow>
              {unknown.length > 0 && (
                <SectionText>
                  <span className="muted">Not offered: {unknown.join(', ')}</span>
                </SectionText>
              )}
            </>
          )}
          <FormError error={catalog.error ?? choices.error} onClose={() => void catalog.reload()} />
        </Section>
      )}
      <FormActions
        submitLabel={mcp ? 'Issue MCP Token' : 'Issue API Token'}
        busy={busy}
        canSubmit={name.trim() !== '' && (!mcp || (hasGrant && unknown.length === 0))}
        onDiscard={onCancel}
        discardLabel="Cancel"
        aside={mcp && !hasGrant ? 'Give it at least one scope.' : undefined}
      />
      <FormError error={error} onClose={() => setError(null)} />
    </WidgetForm>
  );
}

export default TokensWidget;
