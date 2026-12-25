import { describe, expect, it } from 'vitest';
import type { Overlay } from '@/api/maps';
import type { ScreenMap, ScreenSelection } from '@/api/screens';
import { visibleOverlays } from './openMaps';
import { remoteView, sentOverlayStates } from './screenMap';

const map = (sentAt: string): ScreenMap => ({
  latitude: 50,
  longitude: 8,
  zoom: 12,
  overlays: [
    { id: 'a', opacity: 0.5 },
    { id: 'gone', opacity: 1 },
  ],
  sent_at: sentAt,
});
const selection = (sentAt: string): ScreenSelection => ({ mission_id: 'm', sent_at: sentAt });
const early = '2026-01-01T10:00:00.000Z';
const late = '2026-01-01T10:00:01.000Z';
const listed = [{ id: 'a' }, { id: 'b' }] as Overlay[];

describe('remoteView', () => {
  it('follows what was sent last, the view if both were at once', () => {
    expect(remoteView(map(early), selection(late)).flyToSelection).toBe(true);
    expect(remoteView(map(late), selection(early)).flyToSelection).toBe(false);
    expect(remoteView(map(late), selection(late)).flyToSelection).toBe(false);
    expect(remoteView(null, selection(early)).flyToSelection).toBe(true);
    expect(remoteView(null, null)).toMatchObject({ view: null, flyToSelection: false });
  });
});

describe('overlays', () => {
  it('a screen shows the sent ones that are listed', () => {
    expect(sentOverlayStates(map(early), listed)).toEqual({ a: { on: true, opacity: 0.5 } });
    expect(sentOverlayStates(null, listed)).toEqual({});
    expect(sentOverlayStates(map(early), undefined)).toEqual({});
  });

  it('sends those switched on and still there', () => {
    const on = { on: true, opacity: 0.333333 };
    expect(visibleOverlays({ a: on, b: { on: false, opacity: 1 }, gone: on }, listed)).toEqual([
      { id: 'a', opacity: 0.33 },
    ]);
  });
});
