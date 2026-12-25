import { afterEach, describe, expect, it, vi } from 'vitest';
import * as client from './client';
import { fetchWmtsLayers, wmtsLayersPath } from './wmtsLayers';

vi.mock('./client', async (original) => ({
  ...(await original<typeof client>()),
  request: vi.fn(),
}));
const request = vi.mocked(client.request);
afterEach(() => request.mockReset());

describe('fetchWmtsLayers', () => {
  it('sorts by name, ignoring case', async () => {
    request.mockResolvedValue({ wmts_layers: [{ name: 'b' }, { name: 'C' }, { name: 'A' }] });
    expect((await fetchWmtsLayers(wmtsLayersPath)).map((l) => l.name)).toEqual(['A', 'b', 'C']);
  });

  it('is empty with an API that has none, and fails on other errors', async () => {
    request.mockRejectedValue(new client.ApiError(404, 'not found'));
    expect(await fetchWmtsLayers(wmtsLayersPath)).toEqual([]);
    request.mockRejectedValue(new client.ApiError(500, 'broken'));
    await expect(fetchWmtsLayers(wmtsLayersPath)).rejects.toThrow('broken');
  });
});
