# Tokens

Static API tokens and MCP tokens let scripts and AI agents act as you, without a browser sign-in. Each TMD service issues its own.

Open user menu → **Tokens** (the Tokens widget) to issue and revoke your own tokens for the API. Issuing and revoking needs a sign-in with Authentik: it isn't offered with a client certificate. A new token is shown once; copy it then.

- An **API token** works on the API's routes, with your permissions.
- An **MCP token** works only on the API's MCP endpoint, within the scopes you grant it, and never beyond your current rights.

When your account is disabled, your tokens are revoked in every service. The tokens themselves are described in the [API's docs](https://nils-witt.github.io/TMD-API/#/user/tokens).
