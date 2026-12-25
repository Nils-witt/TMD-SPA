# Reverse proxy

The image serves the built app with nginx on plain HTTP (port 8080). In
production it runs behind a reverse proxy that terminates TLS. The services
the app calls (API, address-serv, tile server) have their own hosts and their
own requirements, described in their repositories.

## Must

- **Terminate TLS** and redirect HTTP to HTTPS. The app needs a secure
  context: the OIDC sign-in uses PKCE (`crypto.subtle`), and service workers
  only register over HTTPS. Register `https://<host>/callback` as the redirect
  URI in Authentik.
- **Keep the image's `Cache-Control` headers.** `index.html`, `sw.js`,
  `manifest.webmanifest` and `config.json` are sent with `no-cache`, so a new
  build and changed service URLs are picked up; `/assets/` (hashed names) is
  `immutable`. A proxy or CDN that caches `index.html`, `sw.js` or
  `config.json` keeps users on an old build or the wrong API.
- **Pass every path to the container.** nginx falls back to `index.html` for
  the client-side routes (`/m/...`, `/screen`, `/callback`, ...); don't answer unknown
  paths with a 404 at the proxy.
- **Keep the security headers** the image sets (`X-Content-Type-Options`,
  `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy`, the CSP and the
  report-only CSP). Don't add a second, stricter `Content-Security-Policy`
  without allowing the API, the identity provider, address-serv, the tile
  server, the map style origins and the WMTS servers in `connect-src`/`img-src`.

## Should

- Send `Strict-Transport-Security`; the image does not.
- Not compress again: nginx already gzips text, JS, JSON, SVG and WASM.
- Use `GET /health` as the health check (the image's own `HEALTHCHECK` does).
- Serve the app on its own origin, not under a path prefix: the app, its
  service worker and the redirect URI assume `/`.

- Leave `/screen` ([Screens](../user/screens.md)) reachable where the displays
  are. It needs no sign-in, so a proxy that asks for a login or a client
  certificate has to exempt it for them, with the static files and the API it
  calls.

## Rate limiting

The app is static files, so it needs no tight limit. A generous per-IP limit
(e.g. 50 requests per second, burst 200) protects nginx from floods without
hurting the first load, which fetches many assets and the ~21 MB precache at
once. Rate limit the API, address-serv and the tile server on their own hosts.

## Example (nginx)

```nginx
limit_req_zone $binary_remote_addr zone=spa:10m rate=50r/s;
limit_req_status 429;

server {
    listen 443 ssl;
    http2 on;
    server_name app.example.com;
    # ssl_certificate, ssl_certificate_key ...

    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;

    location / {
        limit_req zone=spa burst=200 nodelay;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_pass http://frontend:8080;
    }
}

server {
    listen 80;
    return 301 https://$host$request_uri;
}
```

With Traefik (as in the TMD compose stack), route the host to port 8080 and
add a `headers` middleware for HSTS and a `rateLimit` middleware.

## Client certificates

The app itself needs no client certificate. For certificate sign-in it calls
separate hosts (`mtlsApiBaseUrl`, `mtlsAddressBaseUrl`, `mtlsTilesBaseUrl`)
served by an mTLS proxy; see the reverse proxy docs of
[the API](https://nils-witt.github.io/TMD-API/#/external/reverse-proxy) and
[address-serv](https://nils-witt.github.io/TMD-Address/#/external/reverse-proxy).
The app only contacts them after the user picks certificate sign-in, since a
browser may prompt for a certificate.
