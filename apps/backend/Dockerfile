FROM node:24-alpine AS base

WORKDIR /app

COPY yarn.lock .yarnrc.yml tsconfig.base.json ./
COPY .yarn .yarn

RUN corepack enable

FROM base AS deps

# Workspace manifests are part of the lockfile; without them the immutable install fails
COPY package.json ./
COPY apps/backend/package.json apps/backend/
COPY apps/frontend/package.json apps/frontend/

RUN yarn install --immutable

FROM base AS builder

COPY --from=deps /app/node_modules ./node_modules
COPY package.json nx.json ./
COPY apps/backend apps/backend

RUN yarn nx build backend

FROM base AS deps-prod

COPY --from=builder /app/apps/backend/dist/package.json ./package.json

RUN yarn install


FROM base AS runner

# Security fixes of Alpine land before the node image is published again.
# The app runs with node only; the bundled npm ships its own vulnerable dependencies
RUN apk upgrade --no-cache \
  && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

ENV NODE_ENV=production

COPY --from=deps-prod /app/node_modules ./node_modules
COPY --from=builder /app/apps/backend/dist ./

EXPOSE 9901

USER node

CMD ["node", "main.js"]
