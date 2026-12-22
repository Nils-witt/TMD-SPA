# Development

```sh
npm ci
make dev        # Vite dev server on http://localhost:5173 (fixed port)
```

The port is fixed, because the redirect URI and the services' CORS settings depend on it. The dev server calls the API at `VITE_API_BASE_URL` (set it in `.env.development`, which Git ignores: copy `.env.example`, which has `http://localhost:8080`).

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

`make hooks` once per clone runs Prettier, oxlint, `tsc -b` and the tests before each commit. Tests are Vitest files next to their module (`*.test.ts`) and cover logic without React or the DOM. Dependencies are pinned to exact versions; Dependabot raises them.

How the code is laid out is in [CLAUDE.md](https://github.com/Nils-witt/TMD-SPA/blob/main/CLAUDE.md) and the `CLAUDE.md` of each `src/` directory.
