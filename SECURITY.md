# Security Policy

## Supported versions

Fixes go into the latest release only. Upgrade to it before reporting, if you can.

| Version               | Supported                   |
| --------------------- | --------------------------- |
| Latest `v1.x` release | Yes                         |
| Older releases        | No                          |
| `main`                | Best effort (not a release) |

## Reporting a vulnerability

Report it privately. Don't open a public issue, pull request or discussion.

1. Open the repository's [Security tab](https://github.com/Nils-witt/TMD-SPA/security) and choose **Report a vulnerability**. This is [GitHub's private vulnerability reporting](https://github.com/Nils-witt/TMD-SPA/security/advisories/new).
2. Describe:
   - the affected version or commit
   - how it is served (the `ghcr.io/nils-witt/tmd-spa` image or your own build, behind which reverse proxy) and how you signed in (Authentik or a client certificate)
   - the steps to reproduce it
   - what an attacker gains
3. A proof of concept helps. Test only against your own deployment, never against someone else's instance or data.

You can expect:

- An acknowledgement within 7 days.
- An assessment, and either a fix plan or the reason it is not treated as a vulnerability.
- Updates in the advisory until it is resolved.
- A fix released as a new version, then the advisory published. You are credited in it unless you ask not to be.

Please keep the report confidential until the advisory is published.

## Scope

In scope is this repository: the single-page app, its nginx image `ghcr.io/nils-witt/tmd-spa` and the image's configuration. That includes, for example:

- cross-site scripting, through mission data, logbook entries, messages, attachments, export template previews or map data
- the sign-in: the authorization code flow with PKCE, token storage and renewal, the client certificate mode, logout
- data left on the device: the offline replica in IndexedDB, the service worker's caches, session and local storage
- sending tokens to the wrong origin, for example to a map style or tile URL
- the image's headers and Content Security Policy

Out of scope:

- Access the API should refuse. The API enforces permissions, so report those to TMD-API, even when the SPA shows the data.
- Issues that need a misconfigured deployment, such as a `config.json` pointing at an untrusted server. See [the reverse proxy docs](docs/external/reverse-proxy.md) for the required setup.
- Vulnerabilities in dependencies without a way to reach them through the app. Dependabot and `npm audit` (`make vuln`) cover those.
- Attacks that need a compromised device or browser.
- The rest of the TMD stack: the API (TMD-API), tmd-kit (TMD-Kit), the tile server (TMD-Tiles), address-serv (TMD-Address), address-collectors and the units server (TMD-Units). Report to the repository concerned. If you are unsure which one, report here.
