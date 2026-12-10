# syntax=docker/dockerfile:1
# Worker shares src/db (schema) and src/lib with the Next.js app; it is
# bundled separately with esbuild so it doesn't depend on the Next build.

FROM node:lts-slim AS deps
WORKDIR /app
COPY package.json yarn.lock .yarnrc.yml ./
RUN npm install -gy corepack && \
    corepack enable && \
    yarn install --immutable

FROM deps AS build
COPY . .
# dist/create-user.mjs is the account CLI (scripts/create-user.ts), for
# `docker compose exec worker node dist/create-user.mjs <email>`.
# dist/backfill-fps.mjs fills in Video.fps for older videos.
RUN yarn prisma generate \
 && npx esbuild worker=src/worker/index.ts create-user=scripts/create-user.ts \
      backfill-fps=scripts/backfill-fps.ts \
      --bundle --platform=node --target=node24 --format=esm \
      --packages=external --outdir=dist --out-extension:.js=.mjs \
 && yarn workspaces focus --all --production

FROM node:lts-slim AS runner
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build --chown=node:node /app/package.json ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
USER node
CMD ["node", "dist/worker.mjs"]
