import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ScreenLink, ScreenSelf } from '@/api/screens';
import { setOnScreen } from '@/api/screenMode';
import { createScreenSession, dataKeyOf, mergeSelf, pollInterval } from './screenSession';

const clearOffline = vi.hoisted(() => vi.fn(() => Promise.resolve()));
vi.mock('@/api/offlineStore', () => ({ clearOffline }));

const hour = 3_600_000;

const link = (patch: Partial<ScreenLink> = {}): ScreenLink => ({
  scope: { id: 's1', name: 'Scope' },
  linked_at: '2026-01-01T00:00:00.000Z',
  expires_at: new Date(Date.now() + hour).toISOString(),
  patients: false,
  messages: false,
  state: { layout: null, selection: null, map: null },
  ...patch,
});

const self = (l: ScreenLink | null): ScreenSelf => ({
  id: 'screen',
  name: 'OTTER-12',
  link: l,
  permissions: l ? ['missions.view'] : [],
});

describe('dataKeyOf', () => {
  it('changes with the link and what it may see, not with its end or state', () => {
    const l = link();
    const key = dataKeyOf('home', self(l));
    expect(dataKeyOf('home', self(null))).toBe('');
    expect(dataKeyOf('home', self({ ...l, expires_at: '2027-01-01T00:00:00Z' }))).toBe(key);
    for (const other of [
      { ...l, patients: true },
      { ...l, messages: true },
      { ...l, scope: { id: '', name: 'Default' } },
      { ...l, linked_at: '2026-01-02T00:00:00.000Z' },
    ]) {
      expect(dataKeyOf('home', self(other))).not.toBe(key);
    }
    expect(dataKeyOf('elw', self(l))).not.toBe(key);
  });
});

describe('mergeSelf', () => {
  it('keeps the parts that did not change', () => {
    const layout = { widgets: [{ widget: 'Map' }] };
    const before = self(link({ state: { layout, selection: null, map: null } }));
    const copy = structuredClone(before);
    expect(mergeSelf(before, copy)).toBe(before);
    copy.link!.state.selection = { mission_id: 'm', sent_at: 'now' };
    const merged = mergeSelf(before, copy);
    expect(merged.link?.state.layout).toBe(layout);
    expect(merged.link?.state.selection).toEqual({ mission_id: 'm', sent_at: 'now' });
  });
});

describe('screen session', () => {
  let answer: () => Response | Promise<Response>;
  let registered: number;
  let tokens: (string | null)[];

  beforeEach(() => {
    vi.useFakeTimers();
    setOnScreen(true);
    clearOffline.mockClear();
    registered = 0;
    tokens = [];
    answer = () => Response.json(self(null));
    const items = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => items.get(k) ?? null,
      setItem: (k: string, v: string) => void items.set(k, v),
      removeItem: (k: string) => void items.delete(k),
    });
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('navigator', { onLine: true });
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
      if (url.endsWith('/register')) {
        registered++;
        const credential = `cred${registered}`;
        return Promise.resolve(Response.json({ id: 'screen', name: 'OTTER-12', credential }));
      }
      tokens.push(new Headers(init?.headers).get('Authorization'));
      return Promise.resolve(answer());
    });
  });
  afterEach(() => {
    setOnScreen(false);
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const settle = () => vi.advanceTimersByTimeAsync(50);

  it('registers once and keeps its credential over a reload', async () => {
    const first = createScreenSession();
    void first.start();
    await settle();
    expect(first.state().self?.name).toBe('OTTER-12');
    expect(tokens).toEqual(['Bearer cred1']);
    const second = createScreenSession();
    void second.start();
    await settle();
    expect(registered).toBe(1);
    expect(tokens.at(-1)).toBe('Bearer cred1');
  });

  it('shows the link and deletes its data once it is gone', async () => {
    const s = createScreenSession();
    void s.start();
    await settle();
    answer = () => Response.json(self(link()));
    await vi.advanceTimersByTimeAsync(pollInterval);
    expect(s.state().self?.link?.scope.id).toBe('s1');
    expect(s.state().dataKey).not.toBe('');
    clearOffline.mockClear();
    answer = () => Response.json(self(null));
    void s.refresh();
    await settle();
    expect(s.state()).toMatchObject({ dataKey: '', clearing: false });
    expect(clearOffline).toHaveBeenCalledTimes(1);
  });

  it('keeps the stored data over a reload with the same link', async () => {
    const l = link();
    answer = () => Response.json(self(l));
    void createScreenSession().start();
    await settle();
    clearOffline.mockClear();
    const s = createScreenSession();
    void s.start();
    await settle();
    expect(s.state().dataKey).not.toBe('');
    expect(clearOffline).not.toHaveBeenCalled();
  });

  it('ends the link by its own clock while the API is away', async () => {
    answer = () => Response.json(self(link()));
    const s = createScreenSession();
    void s.start();
    await settle();
    answer = () => Promise.reject(new TypeError('Failed to fetch'));
    await vi.advanceTimersByTimeAsync(hour / 2);
    expect(s.state().self?.link).not.toBeNull();
    await vi.advanceTimersByTimeAsync(hour / 2);
    expect(s.state().self?.link).toBeNull();
    expect(s.state().dataKey).toBe('');
  });

  it('starts offline with an ended link as unlinked', async () => {
    answer = () => Response.json(self(link()));
    void createScreenSession().start();
    await settle();
    vi.clearAllTimers();
    vi.setSystemTime(Date.now() + 2 * hour);
    answer = () => Promise.reject(new TypeError('Failed to fetch'));
    clearOffline.mockClear();
    const s = createScreenSession();
    void s.start();
    await settle();
    expect(s.state().self?.link).toBeNull();
    expect(clearOffline).toHaveBeenCalled();
  });

  it('registers again when the API forgot it', async () => {
    const s = createScreenSession();
    void s.start();
    await settle();
    answer = () => {
      answer = () => Response.json(self(null));
      return new Response('{}', { status: 401 });
    };
    void s.refresh();
    await settle();
    expect(registered).toBe(2);
    expect(tokens.at(-1)).toBe('Bearer cred2');
    expect(s.state().self).not.toBeNull();
  });

  it('waits longer and longer while the API refuses every credential', async () => {
    answer = () => new Response('{}', { status: 401 });
    void createScreenSession().start();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(registered).toBeGreaterThan(3);
    expect(registered).toBeLessThan(20);
  });
});
