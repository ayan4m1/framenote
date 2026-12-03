# syntax=docker/dockerfile:1
# Worker shares src/db (schema) and src/lib with the Next.js app; it is
# bundled separately with esbuild so it doesn't depend on the Next build.

FROM node:24-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS build
COPY . .
RUN npx prisma generate \
 && npx esbuild src/worker/index.ts \
      --bundle --platform=node --target=node24 --format=esm \
      --packages=external --outfile=dist/worker.mjs \
 && npm prune --omit=dev

FROM node:24-slim AS runner
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build --chown=node:node /app/package.json ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
USER node
CMD ["node", "dist/worker.mjs"]
