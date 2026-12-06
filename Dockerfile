# The app: one Node process, non-root, port 8080. Base images are pinned by digest (the same digest as the Makefile).
FROM node:26.13.0-alpine@sha256:8996bb5821d62a8fd9bb27c1cb07462f3fdce6e47d640c6a881ead0b064ce216 AS build
WORKDIR /app
COPY package.json package-lock.json ./
# `nuxt build` runs the prepare step, so the install needs no scripts and no source.
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

# The OpenTelemetry SDK, outside the Nitro bundle (otel/instrumentation.mjs).
FROM node:26.13.0-alpine@sha256:8996bb5821d62a8fd9bb27c1cb07462f3fdce6e47d640c6a881ead0b064ce216 AS otel
WORKDIR /otel
COPY otel/package.json otel/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY otel/instrumentation.mjs ./

FROM node:26.13.0-alpine@sha256:8996bb5821d62a8fd9bb27c1cb07462f3fdce6e47d640c6a881ead0b064ce216
ARG VERSION=dev
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080 \
    NUXT_APP_VERSION=${VERSION}
WORKDIR /app
COPY --from=build /app/.output ./.output
COPY --from=otel /otel ./otel
USER node
EXPOSE 8080
# Telemetry is on only with OTEL_EXPORTER_OTLP_ENDPOINT (see otel/instrumentation.mjs).
# DEP0205: Node 26 deprecates module.register(), which import-in-the-middle still uses for its ESM hook; without the
# filter the warning lands in the middle of the JSON logs.
CMD ["node", "--disable-warning=DEP0205", "--import", "./otel/instrumentation.mjs", ".output/server/index.mjs"]
