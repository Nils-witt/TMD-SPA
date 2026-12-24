# Service URLs and build settings

## `config.json`

The image (`ghcr.io/nils-witt/tmd-spa`, nginx on port 8080) reads the service URLs at runtime from `/config.json`. When any of the environment variables below is set, the container writes `config.json` from them on every start. Otherwise it keeps the file in place: the image's, or one mounted at `/usr/share/nginx/html/config.json`.

| Variable                | `config.json` key    | Description                                                                                                                                           |
| ----------------------- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `API_BASE_URL`          | `apiBaseUrl`         | URL of the API, as the browser reaches it                                                                                                             |
| `MTLS_API_BASE_URL`     | `mtlsApiBaseUrl`     | URL of the API behind the mTLS proxy, for client certificate sign-in; missing: the one in the app's list of instances, once loaded, else `apiBaseUrl` |
| `ADDRESS_BASE_URL`      | `addressBaseUrl`     | URL of address-serv; empty: no address suggestions                                                                                                    |
| `MTLS_ADDRESS_BASE_URL` | `mtlsAddressBaseUrl` | address-serv behind the mTLS proxy; missing: `addressBaseUrl`                                                                                         |
| `TILES_BASE_URL`        | `tilesBaseUrl`       | URL of the tile server; empty: no map overlays                                                                                                        |
| `MTLS_TILES_BASE_URL`   | `mtlsTilesBaseUrl`   | Tile server behind the mTLS proxy                                                                                                                     |

The container logs each of these variables at startup, with passwords in the URLs masked.

Prefer the environment variables to a file copied in by compose: a container recreated by Watchtower loses the copied file, but keeps its environment.

The address and tile server URLs are fallbacks: admins can set them in the app (Admin → Service URLs), which wins once signed in ([Admin widgets](../runtime/README.md#service-urls)).

A mounted file looks like this:

```json
{
  "apiBaseUrl": "https://api.example.com",
  "mtlsApiBaseUrl": "https://mtls.api.example.com",
  "addressBaseUrl": "https://address.example.com",
  "mtlsAddressBaseUrl": "https://mtls.address.example.com",
  "tilesBaseUrl": "https://tiles.example.com",
  "mtlsTilesBaseUrl": "https://mtls.tiles.example.com"
}
```

## Build settings

| Variable / build arg        | Description                                                                       |
| --------------------------- | --------------------------------------------------------------------------------- |
| `VITE_API_BASE_URL`         | Fallback API URL baked into the bundle, used when `config.json` has none          |
| `APP_VERSION`, `APP_COMMIT` | Build shown in About (default: `package.json`'s version and `git rev-parse HEAD`) |

## Local compose

`compose.yaml` builds the image from the checkout. It reads the variables above from the shell (`API_BASE_URL` defaults to `http://localhost:8080`) and `SPA_PORT` (default `5173`), the local port it publishes.
