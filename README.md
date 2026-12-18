# TMD-SPA (tmd-spa)

TMD-SPA is the web app of Universam, a mission management system for emergency services: a Vite + React 19 (TypeScript) single-page application, served by nginx. It calls the [TMD-API](https://github.com/Nils-witt/TMD-API), and directly [TMD-Address](https://github.com/Nils-witt/TMD-Address) for address suggestions and [TMD-Tiles](https://github.com/Nils-witt/TMD-Tiles) for map overlays.

**Documentation: <https://nils-witt.github.io/TMD-SPA/>** (the source is in [`docs/`](docs/README.md)). It covers the services the app needs, the reverse proxy, the configuration, the admin widgets, a user guide, operations and development.

## Quick start

```sh
npm ci
make dev        # Vite dev server on http://localhost:5173 (fixed port)
```

Released images are at `ghcr.io/nils-witt/tmd-spa` (nginx on port 8080, service URLs from `API_BASE_URL` and the other [variables](docs/configuration/environment.md)). To report a vulnerability, see [SECURITY.md](SECURITY.md).

## License

Copyright (C) 2026 Nils Witt

This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License as published by the Free Software Foundation, version 3 of the License.

This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License for more details.

You should have received a copy of the GNU General Public License along with this program. If not, see <https://www.gnu.org/licenses/>. The full text is in [LICENSE](LICENSE) and [COPYING](COPYING).
