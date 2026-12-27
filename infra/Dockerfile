FROM node:26-bookworm-slim AS build
WORKDIR /workspace
ENV PNPM_HOME=/pnpm
ENV PATH=/pnpm:$PATH
RUN npm install --global pnpm@latest-12

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches patches
COPY apps/api/package.json apps/api/package.json
COPY apps/mobile/package.json apps/mobile/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/contracts/package.json packages/contracts/package.json
COPY packages/i18n/package.json packages/i18n/package.json
COPY packages/queries/package.json packages/queries/package.json
RUN pnpm --filter @bike-parking/api... install --frozen-lockfile
COPY apps/api apps/api
COPY packages/contracts packages/contracts
# The deployed API does not include mobile packages, so their patches stay unused.
RUN pnpm build:api \
    && printf '\nallowUnusedPatches: true\n' >> pnpm-workspace.yaml \
    && pnpm --filter @bike-parking/api deploy --legacy --prod /opt/api

FROM node:26-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
# The parking sync reads OpenStreetMap files with osmium.
RUN apt-get update && apt-get install -y --no-install-recommends osmium-tool && rm -rf /var/lib/apt/lists/*
COPY --from=build --chown=node:node /opt/api ./
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
