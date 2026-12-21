import type { ChannelEvent } from '@/api/layouts';
import type { MissionDrafts } from '../widgets/MissionDetails/missionDrafts';

// The events with one value for the whole channel. drafts is per window
// instead: each window shares its own, and every window shows them all.
// unit (the selected unit) goes with the selection, so layouts need no
// event of their own for it.
type ChannelState = { selection: string | null; unit: string | null };
type StateEvent = keyof ChannelState;

const sharedWith: Record<StateEvent, ChannelEvent> = { selection: 'selection', unit: 'selection' };
const stateEvents = Object.keys(sharedWith) as StateEvent[];

// A window that opens sends hello; every window that knows the channel's state
// answers with state, and every window with drafts answers with them. event
// shares a change; drafts replaces the drafts of the window from, and bye
// drops them (the window closed or left the channel).
type ChannelMessage =
  | { type: 'hello' }
  | { type: 'state'; state: Partial<ChannelState> }
  | { type: 'event'; event: StateEvent; value: string | null }
  | { type: 'drafts'; from: string; drafts: MissionDrafts }
  | { type: 'bye'; from: string };

// Connects the windows of one channel of a layout in this browser.
export type ChannelBus = {
  send: <E extends StateEvent>(event: E, value: ChannelState[E]) => void;
  // This window's drafts, after they changed.
  sendDrafts: (drafts: MissionDrafts) => void;
  close: () => void;
};

type Options = {
  // Others are neither sent nor taken.
  events: ChannelEvent[];
  // Answered to windows that open.
  current: () => ChannelState;
  // A change made in another window, or the channel's state on opening.
  onEvent: <E extends StateEvent>(event: E, value: ChannelState[E]) => void;
  // This window's drafts, answered to windows that open.
  currentDrafts: () => MissionDrafts;
  // The drafts of the window from; null when it closed or left.
  onDrafts: (from: string, drafts: MissionDrafts | null) => void;
};

const channelName = (layoutId: string, channelId: string) =>
  `universam.layout-channel.${layoutId}.${channelId}`;

// Tells this window's drafts from another's; new on each load.
const windowId = crypto.randomUUID();

const isEmpty = (d: MissionDrafts) => Object.keys(d).length === 0;

// Asks the other windows for the state. null without BroadcastChannel; the
// window then works on its own.
export function openChannelBus(
  layoutId: string,
  channelId: string,
  { events, current, onEvent, currentDrafts, onDrafts }: Options,
): ChannelBus | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  const bc = new BroadcastChannel(channelName(layoutId, channelId));
  const shared = new Set(events);
  const sharesDrafts = shared.has('drafts');
  const sharedState = stateEvents.filter((e) => shared.has(sharedWith[e]));
  // known is whether this window knows the channel's state: it got the
  // state from another window, or an event was sent or taken. A window
  // that does not know it does not answer hello, so it never passes on
  // its own empty state as the channel's.
  let known = false;
  // Only the first answer is taken.
  let stated = false;
  // Whether the others hold drafts of this window, so empty ones are sent
  // only to clear them.
  let sentDrafts = false;

  const post = (m: ChannelMessage) => bc.postMessage(m);

  const postDrafts = (drafts: MissionDrafts) => {
    if (isEmpty(drafts) && !sentDrafts) return;
    sentDrafts = !isEmpty(drafts);
    post({ type: 'drafts', from: windowId, drafts });
  };

  bc.onmessage = (e: MessageEvent<ChannelMessage>) => {
    const m = e.data;
    switch (m?.type) {
      case 'hello': {
        if (sharesDrafts) {
          const drafts = currentDrafts();
          if (!isEmpty(drafts)) {
            sentDrafts = true;
            post({ type: 'drafts', from: windowId, drafts });
          }
        }
        if (!known || sharedState.length === 0) return;
        const now = current();
        const state: Partial<ChannelState> = {};
        for (const ev of sharedState) state[ev] = now[ev];
        post({ type: 'state', state });
        return;
      }
      case 'state':
        // A change made here already, or an earlier answer, wins.
        if (known || stated) return;
        stated = true;
        known = true;
        for (const ev of sharedState) if (ev in m.state) onEvent(ev, m.state[ev] ?? null);
        return;
      case 'event':
        // An event this version does not know is left out.
        if (!sharedState.includes(m.event)) return;
        known = true;
        onEvent(m.event, m.value);
        return;
      case 'drafts':
        if (sharesDrafts) onDrafts(m.from, m.drafts);
        return;
      case 'bye':
        if (sharesDrafts) onDrafts(m.from, null);
        return;
    }
  };

  // React does not unmount when the window closes.
  const bye = () => {
    if (sentDrafts) post({ type: 'bye', from: windowId });
    sentDrafts = false;
  };
  window.addEventListener('pagehide', bye);

  post({ type: 'hello' });
  if (sharesDrafts) postDrafts(currentDrafts());

  return {
    send: (event, value) => {
      if (!shared.has(sharedWith[event])) return;
      known = true;
      post({ type: 'event', event, value });
    },
    sendDrafts: (drafts) => {
      if (sharesDrafts) postDrafts(drafts);
    },
    close: () => {
      window.removeEventListener('pagehide', bye);
      bye();
      bc.close();
    },
  };
}
