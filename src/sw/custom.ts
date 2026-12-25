// The map's runtime caching, bundled to /sw-custom.js by the
// customServiceWorker plugin in vite.config.ts and loaded into the
// Workbox-generated service worker with importScripts, before Workbox
// registers its own fetch listener. Workbox's config cannot name a cache per
// request, which a cache per map version and per basemap host needs.
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { ExpirationPlugin } from 'workbox-expiration';
import { StaleWhileRevalidate } from 'workbox-strategies';
import { basemapCacheName, legacyMapTilesCache, overlayCacheOf } from '../api/mapCaches';

declare const self: ServiceWorkerGlobalScope;

// A numbered version never changes: a cached file is served without asking
// the tile server again. Only complete answers are kept.
async function cacheFirst(request: Request, cacheName: string): Promise<Response> {
  const cache = await caches.open(cacheName);
  // The tile server varies on Origin, which is the same for every request of
  // this app.
  const cached = await cache.match(request, { ignoreVary: true });
  if (cached) return cached;
  const response = await fetch(request);
  if (response.status === 200) await cache.put(request, response.clone());
  return response;
}

const basemapStrategies = new Map<string, StaleWhileRevalidate>();

// Basemaps may change at their host, so they are revalidated, and expire
// per host as the single cache did before.
function basemapStrategy(host: string): StaleWhileRevalidate {
  let strategy = basemapStrategies.get(host);
  if (!strategy) {
    strategy = new StaleWhileRevalidate({
      cacheName: basemapCacheName(host),
      plugins: [
        new CacheableResponsePlugin({ statuses: [200] }),
        new ExpirationPlugin({
          maxAgeSeconds: 24 * 60 * 60,
          maxEntries: 3000,
          purgeOnQuotaError: true,
        }),
      ],
    });
    basemapStrategies.set(host, strategy);
  }
  return strategy;
}

// Map styles come from any https host an admin configured, so everything of
// other origins counts, except the API (its data is cached by the app, per
// user), address-serv (/api/ too, its connection probe included, which must
// reach it), the identity provider and the tile server's list and /version.
// A request with credentials is never a basemap: the tile server's are
// behind the user's token or client certificate, and must not outlive the
// sign-in in a basemap cache.
function isBasemapRequest(request: Request, url: URL): boolean {
  if (url.origin === self.location.origin) return false;
  if (request.headers.has('Authorization') || request.credentials === 'include') return false;
  // Asked for anew, as an admin loads a WMTS server's capabilities.
  if (request.cache === 'no-store') return false;
  const p = url.pathname;
  return (
    !p.startsWith('/api/') &&
    !p.startsWith('/auth/') &&
    p !== '/version' &&
    p !== '/maps' &&
    !p.startsWith('/application/') &&
    !p.startsWith('/if/')
  );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  const overlayCache = overlayCacheOf(request.url);
  if (overlayCache) {
    // Workbox's routes leave these URLs alone; this keeps its listener out.
    event.stopImmediatePropagation();
    event.respondWith(cacheFirst(request, overlayCache));
    return;
  }

  if (isBasemapRequest(request, url)) {
    event.stopImmediatePropagation();
    event.respondWith(basemapStrategy(url.host).handle({ event, request }));
  }
});

// Every map request went to one cache before; its tiles would never be read
// again.
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.delete(legacyMapTilesCache));
});
