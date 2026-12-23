# Services and sign-in

| Dependency                                              | Required | Used for                                                           |
| ------------------------------------------------------- | -------- | ------------------------------------------------------------------ |
| [TMD-API](https://github.com/Nils-witt/TMD-API)         | yes      | All data; the OIDC settings (`GET /auth/config`)                   |
| OpenID Connect provider (Authentik)                     | yes      | Sign-in: a public client with the redirect URI `<origin>/callback` |
| [TMD-Address](https://github.com/Nils-witt/TMD-Address) | no       | Address suggestions and reverse lookups                            |
| [TMD-Tiles](https://github.com/Nils-witt/TMD-Tiles)     | no       | Map overlays                                                       |
| mTLS reverse proxy                                      | no       | Sign-in with a client certificate (`mtls*BaseUrl`)                 |

The app finds these services through [`config.json`](../configuration/environment.md) and, for address-serv and the tile server, the service URLs an admin sets in the app ([Admin widgets](../runtime/README.md#service-urls)).

## Authentik

The app signs in with the authorization code flow and PKCE, as a public client. It reads the issuer, client ID and scopes from the API's `GET /auth/config`, so the API's `OIDC_*` settings name the application.

- Register `<origin>/callback` as a redirect URI, for every origin the app is served on, including `http://localhost:5173/callback` for development.
- Tokens are renewed in the background with the refresh token. That needs the `offline_access` scope in the API's `OIDC_SCOPES`; without it, the session ends when the access token expires.
- Logging out uses the provider's `end_session_endpoint`.

Setting up the provider and its application is described in the [API's docs](https://nils-witt.github.io/TMD-API/#/external/authentik).

## CORS and issuers

The app runs on its own origin and calls each service from the browser, so each service must allow it:

| Service      | Setting                                                                                                                                                      |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| API          | The app's origin in `CORS_ALLOWED_ORIGINS`                                                                                                                   |
| address-serv | The app's origin in `CORS_ALLOWED_ORIGINS`, and the issuer of the app's tokens in `OIDC_READONLY_ISSUERS`                                                    |
| Tile server  | The app's origin in `CORS_ALLOWED_ORIGINS`, and the issuer of the app's tokens in `OIDC_READONLY_ISSUERS`; its map permissions decide who sees which overlay |

## Local caches

An admin can list read-only copies of the stack, for example in vehicles ([Admin widgets](../runtime/README.md#instances)). The app then calls the API, address-serv and tile server of the instance in use, so each cache's services need the app's origin in `CORS_ALLOWED_ORIGINS` too. The browser only calls them over HTTPS with a certificate it trusts.

At a cache the app authenticates with an offline pass from the cloud's `POST /auth/offline-pass` rather than the access token, which would also be valid at the cloud.

## Client certificates

For sign-in with a client certificate, the app calls the API (and address-serv and the tile server) on separate hosts behind an mTLS-terminating proxy: `mtlsApiBaseUrl`, `mtlsAddressBaseUrl` and `mtlsTilesBaseUrl`. It contacts them only after the user picks certificate sign-in, since a browser may prompt for a certificate. See the [reverse proxy](reverse-proxy.md#client-certificates).
