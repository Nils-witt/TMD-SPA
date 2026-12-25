import { useCollection } from './collection';
import { ApiError, request } from './client';
import type { EntityMeta } from './entity';
import { listFetcher } from './list';
import type { WmtsSource } from './wmts';

// A layer of a public WMTS server, which every map offers as an overlay. The
// browser loads its tiles itself, without the token. Its ID stands beside
// those of the tile server's maps in overlay states, map defaults and what
// is sent to screens.
export type WmtsLayer = EntityMeta &
  WmtsSource & {
    id: string;
    name: string;
    description: string;
    capabilities_url: string;
    // Its identifier in the capabilities.
    layer: string;
    // Plain text, shown on the map with the layer.
    attribution: string;
  };

export type WmtsLayerInput = Omit<WmtsLayer, 'id' | keyof EntityMeta>;

export const wmtsLayersPath = '/api/v1/wmts-layers';

const fetchAll = listFetcher<WmtsLayer>('wmts_layers');

// By name, ignoring case. An API without WMTS layers has none.
export async function fetchWmtsLayers(path: string): Promise<WmtsLayer[]> {
  try {
    return (await fetchAll(path)).sort((a, b) =>
      a.name.toLowerCase().localeCompare(b.name.toLowerCase()),
    );
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return [];
    throw err;
  }
}

export const useWmtsLayers = () => useCollection(wmtsLayersPath, fetchWmtsLayers);

// The writes need maps.manage.
export const wmtsLayersApi = {
  create: (input: WmtsLayerInput) =>
    request<WmtsLayer>(wmtsLayersPath, { method: 'POST', body: JSON.stringify(input) }),
  patch: (id: string, input: Partial<WmtsLayerInput>) =>
    request<WmtsLayer>(`${wmtsLayersPath}/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
  remove: (id: string) =>
    request<void>(`${wmtsLayersPath}/${encodeURIComponent(id)}`, { method: 'DELETE' }),
};
