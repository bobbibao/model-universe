# syntax=docker/dockerfile:1
# The door of the platform with the admin site in it, which is only files.
# Build it from the repository root: docker build -f apps/admin/Dockerfile .
FROM node:26-slim AS build
WORKDIR /repo
RUN npm install --global pnpm@12.30.1
# Downloads depend on the lockfile only, so a code change reuses this layer.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
RUN pnpm fetch
COPY . .
RUN pnpm install --offline --frozen-lockfile --filter "@mu/admin..."
RUN pnpm --filter "@mu/admin..." build

FROM caddy:2-alpine
COPY infra/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/apps/admin/dist /srv/admin
