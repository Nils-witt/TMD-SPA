import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as client from '@/api/client';
import type { WmtsLayerInput } from '@/api/wmtsLayers';
import {
  type ConfigBundle,
  exportBundle,
  parseBundle,
  planImport,
  runImport,
} from './configBundle';

vi.mock('@/api/client', async (original) => ({
  ...(await original<typeof client>()),
  request: vi.fn(),
}));

const layer = (name: string, more: Partial<WmtsLayerInput> = {}): WmtsLayerInput => ({
  name,
  description: '',
  capabilities_url: 'https://a.example/wmts',
  layer: 'l',
  tile_url: 'https://a.example/{z}/{y}/{x}.png',
  tile_size: 256,
  min_zoom: 0,
  max_zoom: 18,
  bounds: { west: 5, south: 47, east: 15, north: 55 },
  attribution: '',
  ...more,
});
const wanted = new Set(['wmts_layers', 'map_settings'] as const);

let stored: (WmtsLayerInput & { id: string })[];
let defaults: string[];
let writes: [string, string, unknown][];

beforeEach(() => {
  stored = [];
  defaults = [];
  writes = [];
  vi.mocked(client.request).mockImplementation(async (path: string, init?: RequestInit) => {
    const body: unknown = init?.body ? JSON.parse(init.body as string) : null;
    if (init?.method) writes.push([init.method, path, body]);
    if (init?.method === 'POST') return { id: 'created', ...(body as WmtsLayerInput) };
    if (path.startsWith('/api/v1/wmts-layers')) return { wmts_layers: stored };
    return { default_overlays: defaults, proposed_downloads: [] };
  });
});

const bundle = (b: Partial<ConfigBundle>) =>
  parseBundle(JSON.stringify({ format: 'universam-config', version: 4, exported_at: '', ...b }));
const importAll = async (b: ConfigBundle) => {
  const { plan, context } = await planImport(b, wanted);
  expect(await runImport(plan, context)).toEqual([]);
  return plan;
};

describe('WMTS layers in a configuration file', () => {
  it('names the default ones, whose IDs differ between instances', async () => {
    stored = [{ id: 'w1', ...layer('Roads') }];
    defaults = ['tiles-map', 'w1'];
    const b = await exportBundle(wanted);
    expect(b.wmts_layers).toEqual([layer('Roads')]);
    expect(b.map_settings).toMatchObject({
      default_overlays: ['tiles-map'],
      default_wmts_layers: ['Roads'],
    });
  });

  it('creates a layer and switches it on by its new ID', async () => {
    await importAll(
      bundle({
        wmts_layers: [layer('Roads')],
        map_settings: { default_overlays: ['tiles-map'], default_wmts_layers: ['Roads'] },
      }),
    );
    expect(writes).toEqual([
      ['POST', '/api/v1/wmts-layers', layer('Roads')],
      ['PATCH', '/api/v1/map-settings', { default_overlays: ['tiles-map', 'created'] }],
    ]);
  });

  it('updates what differs and leaves the rest', async () => {
    stored = [
      { id: 'w1', ...layer('Roads') },
      { id: 'w2', ...layer('Trails') },
    ];
    const plan = await importAll(
      bundle({ wmts_layers: [layer('roads'), layer('Trails', { max_zoom: 12 })] }),
    );
    expect(plan.unchanged.wmts_layers).toBe(1);
    expect(writes).toEqual([
      ['PATCH', '/api/v1/wmts-layers/w2', layer('Trails', { max_zoom: 12 })],
    ]);
  });

  it('keeps the default layers a file of an older app does not know', async () => {
    stored = [{ id: 'w1', ...layer('Roads') }];
    defaults = ['w1'];
    await importAll(bundle({ map_settings: { default_overlays: ['tiles-map'] } }));
    expect(writes).toEqual([
      ['PATCH', '/api/v1/map-settings', { default_overlays: ['tiles-map', 'w1'] }],
    ]);
  });

  it('skips a default layer that neither side has', async () => {
    const plan = await importAll(
      bundle({ map_settings: { default_overlays: [], default_wmts_layers: ['Gone'] } }),
    );
    expect(plan.skipped).toHaveLength(1);
    expect(writes).toEqual([]);
  });

  it('refuses an incomplete layer', () => {
    expect(() =>
      bundle({ wmts_layers: [{ ...layer('Roads'), bounds: {} } as WmtsLayerInput] }),
    ).toThrow('wmts_layers[0] is invalid');
  });
});
