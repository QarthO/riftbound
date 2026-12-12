FROM node:24-bookworm-slim AS build
WORKDIR /app
RUN npm install -g pnpm@10.34.6
COPY . .
# Keep the pnpm store and build-only dependencies off the relay's disk.
RUN --mount=type=tmpfs,target=/tmp \
    cp -a /app /tmp/build && cd /tmp/build && \
    pnpm install --frozen-lockfile --store-dir=/tmp/store && \
    pnpm build && cp -a dist /app/ && cd /app && \
    pnpm install --prod --offline --frozen-lockfile --store-dir=/tmp/store
FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY serve.mjs package.json ./
ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["node","serve.mjs"]
