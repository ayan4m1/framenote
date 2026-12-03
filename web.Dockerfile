# syntax=docker/dockerfile:1
# Requires `output: "standalone"` in next.config.ts.

FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json yarn.lock .yarnrc.yml ./
RUN npm install -gy corepack && \
    corepack enable && \
    yarn install --immutable

# One-shot migration image (used by the `migrate` compose service).
FROM deps AS migrate
COPY prisma7.config.ts ./
COPY prisma ./prisma
CMD ["yarn", "prisma", "migrate", "deploy", "--config", "prisma7.config.ts"]

FROM deps AS build
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN yarn prisma generate --config prisma7.config.ts && yarn build

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 3000
CMD ["node", "server.js"]
