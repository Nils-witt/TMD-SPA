# syntax=docker/dockerfile:1

# Build the SPA into dist/.
FROM --platform=$BUILDPLATFORM node:26-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY . .
# Fallback origin of the API (TMD-API), baked into the bundle. A config.json
# mounted at /usr/share/nginx/html/config.json overrides it at runtime.
ARG VITE_API_BASE_URL=
# The build the About dialog shows; .git is not in the build context.
ARG APP_VERSION=
ARG APP_COMMIT=
RUN VITE_API_BASE_URL=$VITE_API_BASE_URL APP_VERSION=$APP_VERSION APP_COMMIT=$APP_COMMIT npm run build

# Serve dist/ with a fallback to index.html for client-side routes. The
# unprivileged nginx image runs as the nginx user (101), so it listens on 8080.
FROM nginxinc/nginx-unprivileged:alpine
# The image is rebuilt less often than Alpine fixes packages: take the fixes,
# so Trivy's scan in the Docker workflow passes. APK_REFRESH changes with every
# workflow run, so the layer cache never serves an upgrade older than the run.
USER root
ARG APK_REFRESH
RUN echo "apk refresh ${APK_REFRESH}" && apk upgrade --no-cache
USER 101
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY nginx-headers.conf /etc/nginx/snippets/headers.conf
# Owned by nginx: the entrypoint script writes config.json into it.
COPY --from=build --chown=101:101 /src/dist /usr/share/nginx/html
# Writes config.json from API_BASE_URL etc. on start (see the script).
COPY --chmod=755 docker-entrypoint.d/40-config-json.sh /docker-entrypoint.d/
EXPOSE 8080
# 127.0.0.1, not localhost: nginx listens on IPv4 only, and localhost may
# resolve to ::1. wget is busybox's.
HEALTHCHECK --interval=10s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -q --spider http://127.0.0.1:8080/health || exit 1
