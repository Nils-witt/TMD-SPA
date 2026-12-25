# TMD-SPA

TMD-SPA is the web app of Universam, a mission management system for emergency services. It is a Vite + React 19 (TypeScript) single-page application, served by nginx. It runs on its own origin and calls the [TMD-API](https://github.com/Nils-witt/TMD-API). For address suggestions it also calls [TMD-Address](https://github.com/Nils-witt/TMD-Address) directly, and for map overlays [TMD-Tiles](https://github.com/Nils-witt/TMD-Tiles).

To report a vulnerability, see [SECURITY.md](https://github.com/Nils-witt/TMD-SPA/blob/main/SECURITY.md).

## Features

- **Desktop dashboard** of resizable widget windows under a menu bar: layouts stored by the API, edit mode, multi-monitor arrangements and channels that share a selection between widgets ([The dashboard](user/dashboard.md)).
- **Missions**: list, archive and search, mission details, the logbook with file attachments (PDF and image viewer, OCR), tasks, mission units and patients ([Missions](user/missions.md)).
- **Units**: FMS statuses, status requests to acknowledge, unit scopes, and units on the map ([Units and the AAO](user/units.md)).
- **AAO** (Alarm- und Ausrückeordnung): unit types, a rule per mission type and substitutions; the nearest matching units proposed for a mission, assigned (and alarmed) one by one or all at once.
- **Map** (MapLibre) with configurable styles and overlays: the tile server's maps and WMTS layers.
- **Patients and UHS**: patient records, UHS assignment, arrivals, check-outs, transport requests and statistics, with a dedicated UHS view ([Patients and UHS](user/patients.md)).
- **Reports**: intermediate and final reports from export templates, sharing and signed PDFs.
- **Messages**: in-application chat between user functions, with priorities, tags, transmission ways, attachments and acknowledgements ([Messages](user/messages.md)).
- **Administration**: user functions, permissions, users, groups, scopes, catalogs, workflows, export templates, service URLs, audit log, sessions, backup status, configuration import and export ([Admin widgets](runtime/README.md)).
- **Tokens**: each user issues and revokes their own static API and MCP tokens, with an Authentik sign-in ([Tokens](user/tokens.md)).
- **Responsive view** under `/m` for phones and tablets, a read-only **offline mode**, and a **PWA** that can be installed ([Responsive view, offline and PWA](user/responsive.md)).
- **Sign-in** with Authentik (authorization code + PKCE, background token renewal) or a client certificate through an mTLS proxy; a session per user function and mission scope ([Signing in](user/README.md)).
- **Live updates** over the API's WebSocket event stream.

## How these docs are organized

| Section                   | What it covers                                                                                                                   |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| **External components**   | The services the app calls and what they need for it: the API, Authentik, address-serv, the tile server, CORS, the reverse proxy |
| **Configuration**         | What is set when the container starts or the bundle is built: the service URLs in `config.json`, build arguments                 |
| **Runtime configuration** | What administrators set in the app while it runs: the admin widgets and shared layouts                                           |
| **User guide**            | Using the app: signing in, the dashboard, missions, units, patients, messages, tokens, the responsive view                       |
| **Operations**            | Running the image                                                                                                                |
| **Development**           | Working on the code: commands, layout, releasing                                                                                 |

## Quick start

```sh
npm ci
make dev        # Vite dev server on http://localhost:5173 (fixed port)
```

The dev server calls the API at `VITE_API_BASE_URL` (set it in `.env.development`, which Git ignores: copy `.env.example`). Register `http://localhost:5173/callback` as a redirect URI in Authentik and add `http://localhost:5173` to the services' CORS settings ([Services and sign-in](external/dependencies.md)).
