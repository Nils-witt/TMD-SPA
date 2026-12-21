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
    current: () => ({ selection: null, unit: null }),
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

describe('openChannelBus selected unit', () => {
  function stateBus(events: ChannelEvent[], unit: string | null = null) {
    const got: [string, string | null][] = [];
    const b = openChannelBus(`l${layout}`, 'c1', {
      events,
      current: () => ({ selection: 'm1', unit }),
      onEvent: (event, value) => got.push([event, value]),
      currentDrafts: () => ({}),
      onDrafts: () => {},
    })!;
    open.push(b);
    return { b, got };
  }

  it('goes with the selection', async () => {
    const a = stateBus(['selection']);
    const other = stateBus(['selection']);
    a.b.send('unit', 'u1');
    await settle();
    expect(other.got).toEqual([['unit', 'u1']]);
  });

  it('is not shared by a channel without the selection', async () => {
    const a = stateBus(['drafts']);
    const other = stateBus(['drafts']);
    a.b.send('unit', 'u1');
    await settle();
    expect(other.got).toEqual([]);
  });

  it('is answered to a window that opens', async () => {
    const a = stateBus(['selection'], 'u1');
    a.b.send('selection', 'm1');
    await settle();
    const late = stateBus(['selection']);
    await settle();
    expect(late.got).toEqual([
      ['selection', 'm1'],
      ['unit', 'u1'],
    ]);
  });
});
