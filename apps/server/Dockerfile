# syntax=docker/dockerfile:1
# One image for the api, the worker and the migrations; the command picks the process. Build it from the repository
# root: docker build -f apps/server/Dockerfile .
FROM node:26-slim AS base
WORKDIR /repo

FROM base AS build
RUN npm install --global pnpm@12.30.1
# Downloads depend on the lockfile only, so a code change reuses this layer.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
RUN pnpm fetch
COPY . .
RUN pnpm install --offline --frozen-lockfile --filter "@mu/server..."
RUN pnpm --filter "@mu/server..." build
# Production dependencies only, exactly as locked; workspace packages are copied in instead of linked.
RUN pnpm --config.inject-workspace-packages=true --filter @mu/server deploy --prod /app

FROM base AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=root:root /app/package.json ./
COPY --from=build --chown=root:root /app/node_modules ./node_modules
COPY --from=build --chown=root:root /repo/apps/server/dist ./dist
USER node
CMD ["node", "dist/src/main.js"]
