# Framenote

A self-hosted video review app: upload videos, let the server transcode them, then annotate and share them. It is a [Next.js](https://nextjs.org) app backed by Postgres, with resumable uploads via [tusd](https://github.com/tus/tusd) and an ffmpeg worker, all wired together with Docker Compose.

## How the Docker Compose setup works

`docker-compose.yml` defines the whole stack. Only the gateway is exposed to the host; everything else talks over the internal compose network.

| Service        | Image / build                       | Role                                                                                                                                              |
| -------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gateway`      | `caddy:2-alpine`                    | Single public entry point (host port `WEB_PORT`, default `8080`). Routes requests to the other services so the browser sees one origin (no CORS). |
| `web`          | `web.Dockerfile` (`runner` target)  | The Next.js app (standalone output): pages, API routes, SSE, and the tusd hook endpoint. Writes drawn annotations (PNGs) to `media`.              |
| `tusd`         | `tusproject/tusd`                   | Receives resumable uploads (tus protocol, up to 20 GiB) into the `uploads` volume.                                                                |
| `worker`       | `worker.Dockerfile`                 | Background jobs via pg-boss: ffprobe/ffmpeg transcode, poster frame, timeline thumbnail sprite, clip export, cleanup. Writes results to `media`.  |
| `db`           | `postgres:18-alpine`                | The database. Also the job queue (pg-boss).                                                                                                       |
| `migrate`      | `web.Dockerfile` (`migrate` target) | One-shot: runs `prisma migrate deploy`.                                                                                                           |
| `init-volumes` | `busybox`                           | One-shot: creates the media/upload directories and makes them writable by uid 1000 (the `node` and `tusd` users).                                 |

### Request routing (`Caddyfile`)

| Path            | Goes to                                                                                                                                             |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/files/*`      | `tusd` (streamed, not buffered)                                                                                                                     |
| `/media/*`      | Served directly from the `media` volume by Caddy, with HTTP Range support so `<video>` can seek; `?download` adds `Content-Disposition: attachment` |
| `/api/hooks/*`  | Blocked (`404`). The tusd → web hook is only reachable inside the compose network                                                                   |
| everything else | `web` (Next.js)                                                                                                                                     |

### Upload and processing flow

1. The browser uploads a file to `/files/` with tus-js-client. Caddy proxies it to `tusd`.
2. tusd calls `http://web:3000/api/hooks/tusd`:
   - `pre-create`: the app authorizes the upload and sets the upload ID.
   - `post-finish`: the app enqueues a transcode job in pg-boss.
3. The `worker` picks up the job, reads the raw upload from the `uploads` volume, and writes the processed MP4, `poster.jpg` and `sprite.jpg` to the `media` volume.
4. Caddy serves the processed files from `/media/*`.

Clip exports work the same way: **Export clip** under the player enqueues a `render-clip` job, and the worker re-encodes the A-B loop (or the whole video) from the processed MP4, optionally burning in annotations, applying time scaling and holding 5 s at each pause point. It writes `clips/<clipId>.mp4` next to the video. Clip sizes count toward the total quota of the user who exported them, and each clip must fit their per-file limit.

### Startup order

Compose enforces the dependencies, so a plain `docker compose up` starts things in the right order:

```mermaid
graph TD;
   db-->migrate;
   migrate-->web;
   web-->tusd;
   tusd-->gateway;
   init-volumes-->web;
   init-volumes-->worker;
   init-volumes-->tusd;
```

`web` reports healthy once `GET /api/health` responds. Migrations run on every `up`, so new migrations are applied automatically after you pull and rebuild.

### Volumes

| Volume       | Contents                                                     |
| ------------ | ------------------------------------------------------------ |
| `pg-data`    | Postgres data                                                |
| `uploads`    | Raw tus uploads (written by tusd, read by worker)            |
| `media`      | Processed media (written by worker and web, served by Caddy) |
| `caddy-data` | Caddy state                                                  |

## Running it

### Prerequisites

- Docker with the Compose plugin

### 1. Configure

Copy the config template to `.env` in the repository root. Compose reads it automatically.

```bash
cp .env.default .env
```

The defaults work as-is for running locally. The variables Compose uses are:

| Variable                | Default                 | Purpose                                                                                                                                                                                   |
| ----------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SESSION_SECRET`        | `changemechangeme`      | **Required**, at least 16 characters. Signs session cookies. Generate one with `openssl rand -base64 32`.                                                                                 |
| `POSTGRES_PASSWORD`     | `framenote`             | Postgres password. Only takes effect when the `pg-data` volume is first created.                                                                                                          |
| `PUBLIC_URL`            | `http://localhost:8080` | Public URL of the app. Session cookies are marked `Secure` when this starts with `https://`.                                                                                              |
| `WEB_PORT`              | `8080`                  | Host port the gateway listens on.                                                                                                                                                         |
| `SIGNUP_ENABLED`        | `true`                  | Set to `false` to disable `/signup` and create accounts from the CLI instead (see below).                                                                                                 |
| `MAX_UPLOAD_SIZE`       | `200000000` (200 MB)    | **Required**. Default largest video accepted, in bytes. User groups can override it.                                                                                                      |
| `UPLOAD_SIZE_CAP`       | `MAX_UPLOAD_SIZE`       | Largest video tusd accepts at all, in bytes, and the most a group's per-file limit can be raised to. Must be at least `MAX_UPLOAD_SIZE`.                                                  |
| `MAX_USER_UPLOAD_SIZE`  | `2000000000` (2 GB)     | Default total size of videos and clips one user can have stored at once, in bytes. User groups can override it. Checked on upload and after each clip render.                             |
| `MAX_DRAWING_BYTES`     | `4000000` (4 MB)        | Largest drawn annotation accepted, in bytes. Raising it above 4 MB requires building the image yourself (see below), since the request size limit derived from it is fixed at build time. |
| `MAX_DRAWING_SIDE`      | `2048`                  | Largest drawn annotation accepted, in pixels per side. Drawings are captured at the video's resolution, scaled down to fit this.                                                          |
| `WORKER_THREADS`        | `4`                     | How many ffmpeg jobs (video transcodes and clip renders combined) the worker runs at once.                                                                                                |
| `SMTP_HOST`             | _(empty)_               | SMTP server for password reset and notification emails which the worker sends.                                                                                                            |
| `SMTP_PORT`             | `587`                   | SMTP port.                                                                                                                                                                                |
| `SMTP_USERNAME`         | _(empty)_               | SMTP login. Leave empty for servers that don't require authentication.                                                                                                                    |
| `SMTP_PASSWORD`         | _(empty)_               | SMTP password.                                                                                                                                                                            |
| `SMTP_TLS`              | `false`                 | `true` connects with TLS from the start (usually port 465). `false` upgrades with STARTTLS when the server supports it (usually 587).                                                     |
| `SMTP_FROM`             | `SMTP_USERNAME`         | Sender address for emails, e.g. `Framenote <noreply@example.com>`.                                                                                                                        |
| `PASSWORD_RESET_TTL_MS` | `3600000` (1 hour)      | How long a password reset link stays valid, in milliseconds.                                                                                                                              |

Password reset links point at `PUBLIC_URL` and expire after an hour. Under `yarn dev`, set `PUBLIC_URL=http://localhost:3000` so the links reach `next dev`.

`DATABASE_URL` in the template is only used by tools on the host (see [Local development](#local-development)); containers get their own from `docker-compose.yml`. Compose refuses to start if `SESSION_SECRET` or `MAX_UPLOAD_SIZE` is unset.

### 2. Start

To pull the latest pre-built images from ghcr.io for you, run:

```bash
docker compose up -d
```

If you want to build a dev snapshot, use:

```bash
docker compose up -d --build
```

Check the status of the services with:

```bash
docker compose ps
docker compose logs -f web worker
```

### 3. Open the app

Go to [http://localhost:8080](http://localhost:8080) (or whatever `PUBLIC_URL` / `WEB_PORT` you set) and sign up.

### Creating users from the command line

If `SIGNUP_ENABLED=false`, or you just prefer the CLI, create accounts with the bundled script in the worker container:

```bash
docker compose exec worker node dist/create-user.mjs you@example.com --name "Your Name"
```

It prompts for the password and for the role (`user` or `admin`, default `user`); pass `--role admin` to skip the role prompt. To script it, pipe the password on stdin and add `-T`; the role then defaults to `user` unless `--role` is given:

```bash
printf '%s\n' "$PASSWORD" | docker compose exec -T worker node dist/create-user.mjs you@example.com
```

### Common operations

```bash
# Rebuild and restart after pulling changes (migrations run automatically)
docker compose up -d --build

# Stop everything (data is kept)
docker compose down

# Stop and delete ALL data: database, uploads and processed media
docker compose down -v

# Open a psql shell
docker compose exec db psql -U framenote framenote

# Output the logs from the web and worker containers
docker compose logs -f web worker
```

## Local development

For day-to-day work, run Next.js on the host with `next dev` and keep the supporting services in Docker. `docker-compose.dev.yml` is an override file that:

- publishes Postgres on `127.0.0.1:5432` (`POSTGRES_PORT`) so Prisma on the host can reach it,
- publishes tusd on `127.0.0.1:1080` (`TUSD_PORT`) and points its hooks at `host.docker.internal:3000` (your `next dev`),
- adds a `media` Caddy file server on `127.0.0.1:1081` (`MEDIA_PORT`) that stands in for the gateway's `/media` handler,
- replaces the `media` volume with a bind mount of `./.media`, so drawn annotations that `next dev` writes (to `MEDIA_DIR`, `.media` in `.env.default`) are visible to the media server and the worker.

In development, `next.config.ts` rewrites `/files/*` to tusd and `/media/*` to the media server, so the browser still sees a single origin at `http://localhost:3000`. Override the targets with `TUSD_URL` / `MEDIA_URL` if you changed the ports.

1. Copy `.env.default` to `.env` if you haven't already. Its `DATABASE_URL` points at the Postgres port published on `localhost:5432`, which is what `next dev` and Prisma on the host use. If you changed `POSTGRES_PASSWORD` or `POSTGRES_PORT`, update `DATABASE_URL` to match.

2. Install dependencies and generate the Prisma client:

   ```bash
   yarn install
   yarn db:generate
   ```

3. Start the backing services:

   ```bash
   docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build db tusd media worker
   ```

   Compose also starts their dependencies (`migrate`, `init-volumes`, and the `web` container, which tusd waits on). The `gateway` isn't started, so nothing is listening on port 8080.

4. Run the app:

   ```bash
   yarn dev
   ```

   and open [http://localhost:3000](http://localhost:3000).

The worker runs from its container image, so rebuild it after changing worker code:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build worker
```

Other useful scripts:

| Command                    | What it does                                            |
| -------------------------- | ------------------------------------------------------- |
| `yarn db:migrate`          | Create and apply a new migration (`prisma migrate dev`) |
| `yarn db:studio`           | Open Prisma Studio                                      |
| `yarn user:create <email>` | Create a user from the host                             |
| `yarn lint`                | Run ESLint                                              |

## Production notes

- Set a strong, random `SESSION_SECRET` and a non-default `POSTGRES_PASSWORD` before the first start.
- The `Caddyfile` has `auto_https off` and listens on `:80`. Either put the gateway behind a TLS-terminating proxy, or edit the `Caddyfile` to use your domain and let Caddy obtain certificates (and publish port 443). Set `PUBLIC_URL` to the `https://` URL so session cookies are marked `Secure`.
- The gateway rewrites tusd's upload URLs to origin-relative paths, so uploads work behind any TLS-terminating proxy. Caddy trusts `X-Forwarded-*` headers only from private IP ranges. These headers are used for client IPs.
- Back up the `pg-data` and `media` volumes. `uploads` only holds raw uploads that haven't been processed yet.
