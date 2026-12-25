import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { getResource } from './offlineStore';
import { createResourceCache } from './resource';

describe('resource cache', () => {
  it('stores what may be kept offline, and nothing else', async () => {
    const cache = createResourceCache({ persist: true });
    const show = async (path: string, options?: { persist?: boolean }) => {
      // As useResource: the state is read before the component subscribes.
      cache.state(path);
      cache.subscribe(
        path,
        () => {},
        () => Promise.resolve('data'),
        options,
      );
      await cache.load(path);
      return (await getResource(path))?.data;
    };
    expect(await show('/kept')).toBe('data');
    expect(await show('/secret', { persist: false })).toBeUndefined();
    expect(cache.state('/secret').data).toBe('data');
  });
});
