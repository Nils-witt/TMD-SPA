import { describe, expect, it } from 'vitest';
import {
  localMissionDrafts,
  setRemoteMissionDrafts,
  subscribeMissionDrafts,
} from './missionDrafts';

describe('setRemoteMissionDrafts', () => {
  it('keeps the local drafts apart and notifies only on a change', () => {
    let calls = 0;
    const unsubscribe = subscribeMissionDrafts(() => calls++);
    const local = localMissionDrafts();

    setRemoteMissionDrafts('c1/w', { m1: { status: 'open' } });
    expect(calls).toBe(1);
    expect(localMissionDrafts()).toBe(local);

    setRemoteMissionDrafts('c1/w', null);
    expect(calls).toBe(2);
    // Nothing to forget.
    setRemoteMissionDrafts('c1/w', {});
    expect(calls).toBe(2);
    unsubscribe();
  });
});
