# TMD-SPA (tmd-spa)

TMD-SPA is the web app of a mission management system for emergency services:
a Vite + React 19 (TypeScript) single-page application, served by nginx. It
runs on its own origin and calls the [TMD-API](https://github.com/Nils-witt/TMD-API),
and directly [TMD-Address](https://github.com/Nils-witt/TMD-Address) for
address suggestions and [TMD-Tiles](https://github.com/Nils-witt/TMD-Tiles)
for map overlays.

To run it behind a reverse proxy (TLS, caching, headers, rate limiting), see
[docs/REVERSE-PROXY.md](docs/REVERSE-PROXY.md).

To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Features

- **Desktop dashboard** of resizable widget windows in a macOS-style menu bar
  app: layouts stored by the API, edit mode, multi-monitor arrangements and
  channels that share a selection between widgets.
- **Missions**: list, archive and search, mission details, the logbook with
  file attachments (PDF and image viewer, OCR), tasks, mission units and
  patients.
- **Units**: FMS statuses, status requests to acknowledge, unit scopes, and
  units on the map.
- **AAO** (Alarm- und Ausrückeordnung): unit types, a rule per mission type
  and substitutions; the nearest matching units proposed for a mission,
  assigned (and alarmed) one by one or all at once.
- **Map** (MapLibre) with configurable styles and the tile server's map
  overlays.
- **Patients and UHS**: patient records, UHS assignment, arrivals,
  check-outs, transport requests and statistics, with a dedicated UHS view.
- **Reports**: intermediate and final reports from export templates, sharing
  and signed PDFs.
- **Messages**: in-application chat between user functions, with priorities,
  tags, transmission ways, attachments and acknowledgements.
- **Administration**: user functions, permissions, users, groups, scopes,
  catalogs, workflows, export templates, service URLs, audit log, sessions,
  backup status, configuration import and export.
- **Tokens**: each user issues and revokes their own static API and MCP
  tokens (user menu → Tokens), with an Authentik sign-in.
- **Responsive view** under `/m` for phones and tablets.
- **Sign-in** with Authentik (authorization code + PKCE, background token
  renewal) or a client certificate through an mTLS proxy; a session per user
  function and mission scope.
- **Live updates** over the API's WebSocket event stream.
- **Offline mode** (read-only): the mission domain is replicated into
  IndexedDB, so the app keeps showing the last data.
- **PWA**: installable, precached by a service worker, with an update prompt.

## Dependencies

| Dependency                                              | Required | Used for                                                           |
| ------------------------------------------------------- | -------- | ------------------------------------------------------------------ |
| [TMD-API](https://github.com/Nils-witt/TMD-API)         | yes      | All data; the OIDC settings (`GET /auth/config`)                   |
| OpenID Connect provider (Authentik)                     | yes      | Sign-in: a public client with the redirect URI `<origin>/callback` |
| [TMD-Address](https://github.com/Nils-witt/TMD-Address) | no       | Address suggestions and reverse lookups                            |
| [TMD-Tiles](https://github.com/Nils-witt/TMD-Tiles)     | no       | Map overlays                                                       |
| mTLS reverse proxy                                      | no       | Sign-in with a client certificate (`mtls*BaseUrl`)                 |

Each service must allow the SPA's origin in its `CORS_ALLOWED_ORIGINS`: the
API, address-serv and the tile server. address-serv and the tile server must
also list the issuer of the SPA's tokens in their `OIDC_READONLY_ISSUERS`.

## Quick start

```sh
npm ci
make dev        # Vite dev server on http://localhost:5173 (fixed port)
```

The dev server calls the API at `VITE_API_BASE_URL` (`.env.development`;
override it in `.env.development.local`). Register
`http://localhost:5173/callback` as a redirect URI in Authentik and add
`http://localhost:5173` to the services' CORS settings.

## Configuration

The image (`ghcr.io/nils-witt/tmd-spa`, nginx on port 8080) reads the service
URLs at runtime from `/config.json`. When any of the environment variables
below is set, the container writes `config.json` from them on every start;
otherwise it keeps the file in place (the image's, or one mounted at
`/usr/share/nginx/html/config.json`).

| Variable                | `config.json` key    | Description                                                          |
| ----------------------- | -------------------- | -------------------------------------------------------------------- |
| `API_BASE_URL`          | `apiBaseUrl`         | URL of the API, as the browser reaches it                            |
| `MTLS_API_BASE_URL`     | `mtlsApiBaseUrl`     | URL of the API behind the mTLS proxy, for client certificate sign-in |
| `ADDRESS_BASE_URL`      | `addressBaseUrl`     | URL of address-serv; empty: no address suggestions                   |
| `MTLS_ADDRESS_BASE_URL` | `mtlsAddressBaseUrl` | address-serv behind the mTLS proxy; missing: `addressBaseUrl`        |
| `TILES_BASE_URL`        | `tilesBaseUrl`       | URL of the tile server; empty: no map overlays                       |
| `MTLS_TILES_BASE_URL`   | `mtlsTilesBaseUrl`   | Tile server behind the mTLS proxy                                    |

The address and tile server URLs are fallbacks: admins can set them in the app
(Admin → Service URLs), which wins once signed in.

Build-time settings:

| Variable / build arg        | Description                                                                       |
| --------------------------- | --------------------------------------------------------------------------------- |
| `VITE_API_BASE_URL`         | Fallback API URL baked into the bundle, used when `config.json` has none          |
| `APP_VERSION`, `APP_COMMIT` | Build shown in About (default: `package.json`'s version and `git rev-parse HEAD`) |

`compose.yaml` also reads `SPA_PORT` (default `5173`), the local port it
publishes.

## Development

| Command                      | What it does                                       |
| ---------------------------- | -------------------------------------------------- |
| `make build`                 | `tsc -b && vite build` into `dist/`                |
| `make lint`                  | oxlint; warnings fail                              |
| `make fmt`, `make fmt-check` | Prettier                                           |
| `make test`                  | Vitest                                             |
| `make vuln`                  | `npm audit` of the runtime dependencies            |
| `make check`                 | Lint, format check, tests and build (what CI runs) |
| `./actions.sh`               | The CI workflow's jobs, locally (`-l` lists them)  |
| `make hooks`                 | Enables the pre-commit hook in `.githooks/`        |
| `make docker`                | Builds the nginx image                             |
| `docker compose up --build`  | Builds the image and serves it on `localhost:5173` |

`make hooks` once per clone runs Prettier, oxlint, `tsc -b` and the tests
before each commit. Tests are Vitest files next to their module
(`*.test.ts`) and cover logic without React or the DOM. Dependencies are
pinned to exact versions; Dependabot raises them. How the code is laid out
is in [CLAUDE.md](CLAUDE.md) and the `CLAUDE.md` of each `src/` directory.

## Releasing

Push a `v*` tag (for example `v1.4.0`). The Docker workflow builds the image
with that version as `APP_VERSION`, scans it with Trivy (fixable HIGH and
CRITICAL findings stop it) and pushes it to `ghcr.io/nils-witt/tmd-spa` with
the semver tags. Pushes to `main` publish the `main` and `latest` tags, which
the TMD deployment follows by default (`SPA_TAG`).

## License

Copyright (C) 2026 Nils Witt

This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License as published by the Free Software Foundation, version 3 of the License.

This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License for more details.

You should have received a copy of the GNU General Public License along with this program. If not, see <https://www.gnu.org/licenses/>. The full text is in [LICENSE](LICENSE) and [COPYING](COPYING).
