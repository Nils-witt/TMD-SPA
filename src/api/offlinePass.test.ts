import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { InstanceEntry } from './instances';
import { updateInstances } from './instanceSwitch';
import { currentPass, forgetPass, renewPass } from './offlinePass';

const day = 24 * 60 * 60_000;

describe('offline pass', () => {
  const fetch = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    const m = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
    });
    fetch
      .mockReset()
      .mockImplementation(async () =>
        Response.json({ pass: 'P', expires_at: new Date(Date.now() + day).toISOString() }),
      );
    vi.stubGlobal('fetch', fetch);
    updateInstances([
      {
        id: 'elw',
        name: 'ELW',
        kind: 'cache',
        api_url: 'https://elw',
        enabled: true,
      } as InstanceEntry,
    ]);
  });

  afterEach(() => {
    updateInstances([]);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('is renewed after an hour and gone after a day', async () => {
    expect(await renewPass('anna', 'token')).toBe(true);
    expect(fetch.mock.calls[0]?.[0]).toBe('/auth/offline-pass');
    expect(currentPass()).toBe('P');
    expect(await renewPass('anna', 'token')).toBe(false);
    vi.advanceTimersByTime(60 * 60_000);
    expect(await renewPass('anna', 'token')).toBe(true);
    vi.advanceTimersByTime(day);
    expect(currentPass()).toBeNull();
  });

  it("is not another user's", async () => {
    await renewPass('anna', 'token');
    expect(await renewPass('ben', 'token')).toBe(true);
  });

  it('is only asked for with a token and a cache to use it at', async () => {
    expect(await renewPass('anna', null)).toBe(false);
    updateInstances([]);
    expect(await renewPass('anna', 'token')).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('survives a cloud that issues none', async () => {
    await renewPass('anna', 'token');
    vi.advanceTimersByTime(2 * 60 * 60_000);
    fetch.mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await renewPass('anna', 'token')).toBe(false);
    expect(currentPass()).toBe('P');
    forgetPass();
    expect(currentPass()).toBeNull();
  });
});
