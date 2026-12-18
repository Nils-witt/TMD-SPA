import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { overlayCacheName } from './mapCaches';
import type { Overlay } from './maps';
import {
  answeredVersions,
  answerProposal,
  downloadStatusText,
  proposedOverlays,
} from './proposedDownloads';

const overlay = (id: string, version = '1'): Overlay => ({
  id,
  name: id.toUpperCase(),
  description: '',
  version,
});

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, v),
  };
}

describe('proposedOverlays', () => {
  it("keeps the admin's order and skips overlays the tile server does not list", () => {
    const listed = [overlay('a'), overlay('b'), overlay('c')];
    expect(proposedOverlays(['c', 'gone', 'a'], listed).map((o) => o.id)).toEqual(['c', 'a']);
    expect(proposedOverlays([], listed)).toEqual([]);
  });
});

describe('answerProposal', () => {
  beforeEach(() => vi.stubGlobal('localStorage', memoryStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it('holds for the session and the answered versions only', () => {
    answerProposal('s1', [overlay('a', '3')]);
    answerProposal('s1', [overlay('b', '1')]);
    expect(answeredVersions('s1')).toEqual(
      new Set([overlayCacheName('a', '3'), overlayCacheName('b', '1')]),
    );
    // A new version is asked about again.
    expect(answeredVersions('s1').has(overlayCacheName('a', '4'))).toBe(false);
    // So is everything in the next session, which replaces the answers.
    expect(answeredVersions('s2').size).toBe(0);
    answerProposal('s2', [overlay('c')]);
    expect(answeredVersions('s2')).toEqual(new Set([overlayCacheName('c', '1')]));
    expect(answeredVersions('s1').size).toBe(0);
  });

  it('reads damaged storage as no answers', () => {
    localStorage.setItem('universam.proposedDownloads', '{nope');
    expect(answeredVersions('s1').size).toBe(0);
  });
});

describe('downloadStatusText', () => {
  it('describes each state', () => {
    expect(downloadStatusText({ status: 'none' })).toBe('Not downloaded');
    expect(downloadStatusText({ status: 'downloading', done: 1, total: 4 })).toMatch(
      /^Downloading, 25\s?%$/,
    );
    expect(downloadStatusText({ status: 'unknown' })).toBe('');
  });
});
