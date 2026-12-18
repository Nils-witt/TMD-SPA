# Releasing

Push a `v*` tag (for example `v1.4.0`). The Docker workflow builds the image with that version as `APP_VERSION`, scans it with Trivy (fixable HIGH and CRITICAL findings stop it) and pushes it to `ghcr.io/nils-witt/tmd-spa` with the semver tags.

Pushes to `main` publish the `main` and `latest` tags, which the TMD deployment follows by default (`SPA_TAG`).
