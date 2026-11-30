# syntax=docker/dockerfile:1
# Multi-stage build on node:22-bookworm-slim. better-sqlite3 ships a prebuilt linux-x64/arm64 binary
# (glibc), so no compiler is needed; the runtime image uses the same base so the binary loads.

FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# --ignore-scripts: better-sqlite3 loads its bundled prebuilt binary, the implicit node-gyp step would need python and a compiler.
RUN npm ci --ignore-scripts

FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    DATABASE_PATH=/data/hisaabsuno.db
# ca-certificates: libsql (the Turso client, Rust) trusts only the system CA store, which the slim image lacks
# ("no valid native root CA certificates found"). Node's own fetch bundles its CAs and does not need this.
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates \
 && rm -rf /var/lib/apt/lists/*
# /data is the named volume: SQLite file lives here and survives rebuilds.
RUN mkdir -p /data && chown node:node /data
COPY --from=build --chown=node:node /app/.next/standalone ./
# The file tracer keeps only some prebuilt binaries; take the whole package so linux-arm64 (Apple Silicon hosts) works too.
COPY --from=deps --chown=node:node /app/node_modules/better-sqlite3 ./node_modules/better-sqlite3
# libsql (hosted mode only, loaded at run time so the tracer cannot see it): the package, its prebuilt binary, its deps.
COPY --from=deps --chown=node:node /app/node_modules/libsql ./node_modules/libsql
COPY --from=deps --chown=node:node /app/node_modules/@libsql ./node_modules/@libsql
COPY --from=deps --chown=node:node /app/node_modules/@neon-rs ./node_modules/@neon-rs
COPY --from=deps --chown=node:node /app/node_modules/detect-libc ./node_modules/detect-libc
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
VOLUME ["/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
