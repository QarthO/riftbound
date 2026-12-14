FROM node:24-bookworm-slim AS runtime
WORKDIR /app
RUN --mount=type=tmpfs,target=/tmp npm install -g pnpm@10.34.6 --cache=/tmp/npm

# Reuse the runtime dependency layer across source-only releases.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN --mount=type=tmpfs,target=/tmp \
    pnpm install --prod --frozen-lockfile --store-dir=/tmp/store && \
    find node_modules/.pnpm -type f \( -name '*.map' -o -name '*.d.ts' -o -name '*.d.mts' \) -delete

FROM runtime AS build
WORKDIR /source
COPY . .
# Keep the pnpm store and build-only dependencies off the relay's disk.
RUN --mount=type=tmpfs,target=/tmp \
    cp -a /source /tmp/build && cd /tmp/build && \
    pnpm install --frozen-lockfile --store-dir=/tmp/store && \
    pnpm build && cp -a dist /source/

FROM runtime
COPY --from=build /source/dist ./dist
COPY archive ./archive
COPY serve.mjs telemetry.mjs ./
COPY src/site.ts src/paths.ts src/events.ts ./src/
ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["node","serve.mjs"]
