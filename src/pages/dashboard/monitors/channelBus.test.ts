import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ChannelEvent } from '@/api/layouts';
import type { MissionDrafts } from '../widgets/MissionDetails/missionDrafts';
import { type ChannelBus, openChannelBus } from './channelBus';

// The node environment has BroadcastChannel but no window.
beforeAll(() => {
  if (typeof window === 'undefined') vi.stubGlobal('window', new EventTarget());
});

let layout = 0;
const open: ChannelBus[] = [];

afterEach(() => {
  for (const b of open.splice(0)) b.close();
  layout++;
});

function bus(events: ChannelEvent[], own: MissionDrafts = {}) {
  const got: (MissionDrafts | null)[] = [];
  const b = openChannelBus(`l${layout}`, 'c1', {
    events,
    current: () => ({ selection: null }),
    onEvent: () => {},
    currentDrafts: () => own,
    onDrafts: (_from, d) => got.push(d),
  })!;
  open.push(b);
  return { b, got };
}

// BroadcastChannel delivers asynchronously.
const settle = () => new Promise((r) => setTimeout(r, 20));

const draft: MissionDrafts = { m1: { address_coordinates: { lat: 50, lon: 7 } } };

describe('openChannelBus drafts', () => {
  it('sends drafts to the other windows and clears them', async () => {
    const a = bus(['drafts']);
    const other = bus(['drafts']);
    a.b.sendDrafts(draft);
    await settle();
    expect(other.got).toEqual([draft]);
    a.b.sendDrafts({});
    await settle();
    expect(other.got).toEqual([draft, {}]);
  });

  it('answers a window that opens with its drafts', async () => {
    bus(['drafts'], draft);
    await settle();
    const late = bus(['drafts']);
    await settle();
    expect(late.got).toEqual([draft]);
  });

  it('says bye on close, only after sending drafts', async () => {
    const quiet = bus(['drafts']);
    const a = bus(['drafts']);
    const other = bus(['drafts']);
    quiet.b.close();
    a.b.sendDrafts(draft);
    await settle();
    a.b.close();
    await settle();
    expect(other.got).toEqual([draft, null]);
  });

  it('ignores drafts on a channel that does not share them', async () => {
    const a = bus(['drafts']);
    const other = bus(['selection']);
    a.b.sendDrafts(draft);
    await settle();
    expect(other.got).toEqual([]);
  });
});
