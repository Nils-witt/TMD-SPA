# Docker

The image is `ghcr.io/nils-witt/tmd-spa`: nginx serving the built app on port 8080.

```sh
docker run -d -p 8080:8080 \
  -e API_BASE_URL=https://api.example.com \
  ghcr.io/nils-witt/tmd-spa:latest
```

The service URLs are set with environment variables or a mounted `config.json` ([Service URLs and build settings](../configuration/environment.md)).

- **Health.** nginx answers `GET /health` with 200. There is no `/ready`, as nginx has nothing to wait for. The image's `HEALTHCHECK` asks `/health` with busybox `wget`.
- **Routes.** nginx falls back to `index.html` for the app's own routes (`/m/...`, `/callback`, ...).
- **Headers.** `nginx-headers.conf` sets `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, a `Permissions-Policy`, an enforced CSP of `frame-ancestors 'self'; base-uri 'self'`, and the full CSP as report-only. nginx gzips text.
- **Caching.** `index.html`, `sw.js`, `manifest.webmanifest` and `config.json` are sent with `no-cache`; `/assets/` (hashed names) is `immutable`.

In production the image runs behind a reverse proxy that terminates TLS; see [Reverse proxy](../external/reverse-proxy.md).

To try the image locally against a running API:

```sh
docker compose up --build   # serves it on localhost:5173 (SPA_PORT)
```
