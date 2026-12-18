import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatBytes, readStorage, requestPersistence, storageSupported } from './storageEstimate';

afterEach(() => vi.unstubAllGlobals());

describe('formatBytes', () => {
  it('picks the unit and keeps one decimal above bytes', () => {
    expect(formatBytes(512, 'en')).toBe('512 byte');
    expect(formatBytes(1536, 'en')).toBe('1.5 kB');
    expect(formatBytes(250 * 1024 * 1024, 'en')).toBe('250 MB');
    expect(formatBytes(3.25 * 1024 ** 3, 'en')).toBe('3.3 GB');
  });
});

describe('readStorage', () => {
  it('reads the estimate and whether the data is kept', async () => {
    const persist = vi.fn(async () => true);
    let persisted = false;
    vi.stubGlobal('navigator', {
      storage: {
        estimate: async () => ({ usage: 10, quota: 100 }),
        persisted: async () => persisted,
        persist: async () => {
          persisted = await persist();
          return persisted;
        },
      },
    });
    expect(storageSupported()).toBe(true);
    expect(await readStorage()).toEqual({
      usage: 10,
      quota: 100,
      persisted: false,
      canPersist: true,
    });
    expect(await requestPersistence()).toBe(true);
    expect((await readStorage())?.persisted).toBe(true);
  });

  it('tells nothing without the Storage API', async () => {
    vi.stubGlobal('navigator', {});
    expect(storageSupported()).toBe(false);
    expect(await readStorage()).toBeNull();
    expect(await requestPersistence()).toBe(false);
  });

  it('without persist, cannot ask and counts as not persistent', async () => {
    vi.stubGlobal('navigator', { storage: { estimate: async () => ({}) } });
    expect(await readStorage()).toEqual({
      usage: null,
      quota: null,
      persisted: false,
      canPersist: false,
    });
  });
});
