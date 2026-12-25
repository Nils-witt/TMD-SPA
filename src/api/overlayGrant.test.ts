import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './client';
import { createOverlayGrant, renewBefore } from './overlayGrant';

const lifetime = 10 * 60_000;
const answer = (token: string | null) => ({
  token,
  expires_at: token === null ? null : new Date(Date.now() + lifetime).toISOString(),
});

describe('overlay grant', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('asks for no token without overlays', async () => {
    const load = vi.fn(() => Promise.resolve(answer('t')));
    const grant = createOverlayGrant(load);
    expect(grant.key()).toBeNull();
    grant.set([], 'a');
    expect(grant.key()).toBe('');
    expect(await grant.usable()).toBe(false);
    expect(load).not.toHaveBeenCalled();
  });

  it('renews the token before it expires and then reloads what needs it', async () => {
    let n = 0;
    const load = vi.fn(() => Promise.resolve(answer(`t${++n}`)));
    const renewed = vi.fn();
    const grant = createOverlayGrant(load);
    grant.onRenewed(renewed);
    grant.set(['b', 'a'], 'x');
    expect(await grant.usable()).toBe(true);
    expect(grant.key()).toBe('a,b');
    expect(grant.current()).toBe('t1');
    expect(renewed).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(lifetime - renewBefore);
    expect(grant.current()).toBe('t2');
    expect(renewed).toHaveBeenCalledTimes(1);
  });

  it('drops the token with the link and with another map view', async () => {
    let n = 0;
    const grant = createOverlayGrant(() => Promise.resolve(answer(`t${++n}`)));
    const renewed = vi.fn();
    grant.onRenewed(renewed);
    grant.set(['a'], 'x');
    await grant.usable();
    grant.set(['a'], 'x');
    expect(grant.current()).toBe('t1');
    // Sent again, perhaps by someone who sees less.
    grant.set(['a'], 'y');
    expect(grant.current()).toBeNull();
    await grant.usable();
    expect(grant.current()).toBe('t2');
    expect(renewed).toHaveBeenCalledTimes(1);
    grant.set(null);
    expect(grant.current()).toBeNull();
    expect(grant.key()).toBeNull();
  });

  it('ignores a late answer for the grant before', async () => {
    const waiting: ((v: ReturnType<typeof answer>) => void)[] = [];
    const grant = createOverlayGrant(() => new Promise((resolve) => waiting.push(resolve)));
    grant.set(['a'], 'x');
    grant.set(['b'], 'y');
    waiting[0]?.(answer('old'));
    await vi.advanceTimersByTimeAsync(0);
    expect(grant.current()).toBeNull();
    waiting[1]?.(answer('new'));
    await vi.advanceTimersByTimeAsync(0);
    expect(grant.current()).toBe('new');
  });

  it('tries again after a failure', async () => {
    let fail = true;
    const grant = createOverlayGrant(() =>
      fail ? Promise.reject(new ApiError(0, 'offline')) : Promise.resolve(answer('t')),
    );
    const renewed = vi.fn();
    grant.onRenewed(renewed);
    grant.set(['a'], 'x');
    await expect(grant.usable()).rejects.toThrow('offline');
    fail = false;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(grant.current()).toBe('t');
    expect(renewed).toHaveBeenCalledTimes(1);
  });
});
