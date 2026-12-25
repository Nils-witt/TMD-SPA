import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addressUrl,
  authHeaders,
  request,
  screenRegisterPath,
  setAccessTokenSource,
  setServiceToken,
} from './client';
import { readOnly } from './connectivity';
import { isScreenPath, setOnScreen } from './screenMode';

describe('screen mode', () => {
  const fetched: string[] = [];

  beforeEach(() => {
    setOnScreen(true);
    setAccessTokenSource(() => 'credential');
    fetched.length = 0;
    vi.stubGlobal('fetch', (url: string) => {
      fetched.push(url);
      return Promise.resolve(new Response('{}', { status: 200 }));
    });
  });
  afterEach(() => {
    setOnScreen(false);
    setAccessTokenSource(() => null);
    vi.unstubAllGlobals();
  });

  it('is /screen only', () => {
    expect(isScreenPath('/screen')).toBe(true);
    expect(isScreenPath('/screen/')).toBe(true);
    expect(isScreenPath('/screens')).toBe(false);
    expect(isScreenPath('/m/screen')).toBe(false);
  });

  it('sends no change but the registration', async () => {
    expect(readOnly()).toBe(true);
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      await expect(request('/api/v1/missions', { method })).rejects.toThrow(/only shows data/);
    }
    expect(fetched).toEqual([]);
    await request(screenRegisterPath, { method: 'POST' }, { anonymous: true });
    await request('/api/v1/missions');
    expect(fetched).toHaveLength(2);
  });

  it('gives its credential to no other service', () => {
    expect(authHeaders()).toEqual({});
    expect(addressUrl('/api/suggest')).toBeNull();
    setServiceToken({ current: () => 'overlay', refresh: () => Promise.resolve() });
    expect(authHeaders()).toEqual({ Authorization: 'Bearer overlay' });
  });
});
