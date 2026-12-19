import { describe, expect, it } from 'vitest';
import { focusPadding, minPanelSize, parsePanelSize, resizePanel } from './panelSize';

const max = { width: 800, height: 600 };

describe('resizePanel', () => {
  it('widens when dragged left and grows when dragged down', () => {
    expect(resizePanel({ width: 256, height: 300 }, -44, 50, max)).toEqual({
      width: 300,
      height: 350,
    });
  });

  it('keeps within the minimum and what the map leaves free', () => {
    expect(resizePanel({ width: 256, height: 300 }, 500, -500, max)).toEqual(minPanelSize);
    expect(resizePanel({ width: 256, height: 300 }, -2000, 2000, max)).toEqual(max);
  });

  it('keeps the minimum on a map smaller than it', () => {
    expect(resizePanel({ width: 256, height: 300 }, 0, 0, { width: 100, height: 50 })).toEqual(
      minPanelSize,
    );
  });
});

describe('parsePanelSize', () => {
  it('reads a stored size, at least the minimum', () => {
    expect(parsePanelSize({ width: 300.4, height: 400 })).toEqual({ width: 300, height: 400 });
    expect(parsePanelSize({ width: 10, height: 10 })).toEqual(minPanelSize);
  });

  it('is null for anything else', () => {
    expect(parsePanelSize(null)).toBeNull();
    expect(parsePanelSize({ width: '300', height: 400 })).toBeNull();
    expect(parsePanelSize({ width: Number.NaN, height: 400 })).toBeNull();
  });
});

describe('focusPadding', () => {
  it('keeps the shape clear of the panel', () => {
    expect(focusPadding({ width: 1200, height: 800 }, 300)).toEqual({
      top: 48,
      right: 348,
      bottom: 48,
      left: 48,
    });
  });

  it('ignores the panel on a narrow map', () => {
    expect(focusPadding({ width: 400, height: 800 }, 300)).toEqual({
      top: 48,
      right: 48,
      bottom: 48,
      left: 48,
    });
  });

  it('shrinks the margin on a small map', () => {
    expect(focusPadding({ width: 100, height: 80 }, 0)).toEqual({
      top: 20,
      right: 20,
      bottom: 20,
      left: 20,
    });
  });
});
