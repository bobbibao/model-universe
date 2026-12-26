# syntax=docker/dockerfile:1
# The pages of the shop. Build it from the repository root: docker build -f apps/storefront/Dockerfile .
FROM node:26-slim AS build
WORKDIR /repo
RUN npm install --global pnpm@12.30.1
# Downloads depend on the lockfile only, so a code change reuses this layer.
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
RUN pnpm fetch
COPY . .
RUN pnpm install --offline --frozen-lockfile --filter "@mu/storefront..."
# Guides and service pages are made here once, with the address of the shop in them.
ARG SHOP_PUBLIC_URL
# Whether the pages lead to the assistant, which needs the Agent Server.
ARG SHOP_HAS_ASSISTANT=false
# The public ids of the accounts that measure ads, which the pages made here hold too.
ARG META_PIXEL_ID GOOGLE_TAG_ID GOOGLE_ADS_CONVERSION_LABEL TIKTOK_PIXEL_ID
RUN test -n "$SHOP_PUBLIC_URL" && SHOP_PUBLIC_URL="$SHOP_PUBLIC_URL" SHOP_HAS_ASSISTANT="$SHOP_HAS_ASSISTANT" \
    META_PIXEL_ID="$META_PIXEL_ID" GOOGLE_TAG_ID="$GOOGLE_TAG_ID" \
    GOOGLE_ADS_CONVERSION_LABEL="$GOOGLE_ADS_CONVERSION_LABEL" TIKTOK_PIXEL_ID="$TIKTOK_PIXEL_ID" \
    NEXT_TELEMETRY_DISABLED=1 \
    pnpm --filter "@mu/storefront..." build

FROM node:26-slim AS runtime
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=6050
WORKDIR /app
COPY --from=build /repo/apps/storefront/.next/standalone ./
COPY --from=build /repo/apps/storefront/.next/static ./apps/storefront/.next/static
COPY --from=build /repo/apps/storefront/public ./apps/storefront/public
USER node
CMD ["node", "apps/storefront/server.js"]
