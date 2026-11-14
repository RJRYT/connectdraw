# ConnectDraw — Collaborative Drawing PWA

ConnectDraw is a web-only, installable Progressive Web App for private real-time collaborative drawing and chat. Two participants share a canvas, see each other's completed strokes, and exchange room messages. The browser application can be installed on supported desktop and mobile browsers and caches its app shell for offline reopening.

> **Scope:** ConnectDraw is a browser/PWA project. There is no native Android/iOS application, Capacitor project, home-screen widget, Redis service, Firebase integration, or MinIO/object-storage dependency.

## Technology stack

- **Web client:** React 18, Vite, TypeScript, Tailwind CSS, React Router, Zustand, TanStack Query, Lucide React
- **Drawing:** HTML Canvas, Pointer Events, normalized coordinates, device-pixel-ratio-aware rendering
- **Realtime:** Socket.IO client and Express Socket.IO server
- **API:** Node.js, Express, TypeScript, Zod, JWT access tokens, HTTP-only refresh cookies
- **Persistence:** MongoDB and Mongoose (including the authoritative drawing operation log and messages)
- **PWA:** Web App Manifest, installable app icons, custom service worker, offline app-shell cache, update-safe asset caching
- **Deployment:** Docker Compose, Express static hosting, MongoDB

## Prerequisites

- Node.js 22 or newer
- npm 10 or newer
- MongoDB 7 or newer (or Docker and Docker Compose)

No Android SDK, Java, Gradle, Redis, MinIO, Firebase credentials, or cloud storage account is required.

## Local development

1. Install dependencies from the repository root:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env` and replace both JWT secrets with long, random values:

   ```bash
   cp .env.example .env
   ```

3. Start MongoDB locally, then start both workspaces:

   ```bash
   npm run dev
   ```

4. Open `http://localhost:5173`.

Vite proxies `/api` and `/socket.io` to the Express API at `http://localhost:4000`. The browser client uses same-origin URLs, so a separate production socket URL is not needed.

## Docker Compose

Create `.env` from `.env.example`, then run:

```bash
docker compose up --build
```

Open `http://localhost:8080`. Compose starts MongoDB and one Express service that serves both the API and the built web/PWA client. MongoDB data is kept in the `mongo_data` volume.

To stop the stack:

```bash
docker compose down
```

To remove the local database volume as well (destructive):

```bash
docker compose down -v
```

## PWA installation and offline behavior

ConnectDraw includes:

- `apps/client/public/manifest.webmanifest` — app identity, launch URL, display mode, colors, and icon declarations
- `apps/client/public/service-worker.js` — app-shell and static asset caching
- `apps/client/public/icons/` — 192px, 512px, maskable, and Apple touch icons
- Install metadata in `apps/client/index.html`
- Service worker registration in `apps/client/src/pwa.ts`
- An install button when the browser provides the `beforeinstallprompt` event

Serve the site over **HTTPS** in production (or `localhost` during development). After the first successful visit and service-worker installation, the PWA can reopen its cached application shell while offline. Authentication, room loading, drawing synchronization, and messaging still require an internet connection; private API and Socket.IO traffic are deliberately excluded from the service-worker cache.

For a production-mode local PWA test (the service worker is intentionally disabled in Vite development mode), run `npm run build -w apps/client` and then `npm run preview -w apps/client`; open `http://localhost:4173`. Read [docs/PWA.md](docs/PWA.md) for browser installation, manifest, service-worker lifecycle, cache strategy, testing, and troubleshooting.

## Build, typecheck, and tests

```bash
npm run typecheck
npm run build
npm test
```

The web build is emitted to `apps/client/dist`; the API build is emitted to `apps/server/dist`. The production server expects both build outputs and serves the client files alongside the API.

## Environment variables

See `.env.example`.

| Variable             | Purpose                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`           | `development`, `test`, or `production`                                                                  |
| `PORT`               | Server port (default `4000`)                                                                            |
| `CLIENT_ORIGIN`      | Exact browser origin allowed by CORS                                                                    |
| `MONGODB_URI`        | MongoDB connection string                                                                               |
| `JWT_ACCESS_SECRET`  | Secret for short-lived access JWTs                                                                      |
| `JWT_REFRESH_SECRET` | Reserved refresh-token signing secret; current refresh tokens are random opaque values stored as hashes |
| `COOKIE_SECURE`      | Set `true` behind HTTPS in production                                                                   |
| `VITE_API_URL`       | Browser API base path; defaults to `/api`                                                               |

For Docker Compose, the browser origin is `http://localhost:8080` by default. Set `DOCKER_CLIENT_ORIGIN` when hosting it at a different origin.

## Production deployment

1. Set strong independent JWT secrets through a secret manager.
2. Set `NODE_ENV=production` and `COOKIE_SECURE=true`.
3. Set `DOCKER_CLIENT_ORIGIN` to the exact public HTTPS site origin when using Docker Compose.
4. Configure MongoDB authentication, network access restrictions, backups, and monitoring.
5. Terminate TLS at a trusted reverse proxy. Preserve WebSocket upgrade headers for `/socket.io/`.
6. The production server serves the web app, API, and Socket.IO under one origin, avoiding cross-site cookie and CORS complexity.
7. Verify the production origin's manifest, icon URLs, and service-worker scope.

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) and [docs/PWA.md](docs/PWA.md).

## Current implementation boundaries

The current implementation baseline includes registration/login with refresh cookies, profile endpoints, private room creation/listing, room-authorized Socket.IO joins, persisted drawing operations, room chat, a pointer-based canvas, and a web PWA shell.

The application is **not yet a complete production-certified release**. The connection invitation lifecycle, robust collaborative undo/rebase, live stroke batching, snapshot generation/compaction, message attachments/read receipts, web push notifications, full two-browser end-to-end suite, load testing, and independent security review remain incomplete. The current drawing log is MongoDB-backed; no external object store is configured. Offline support is for the application shell and static assets, not offline collaboration or queued writes.

See [BUILD-STATUS.md](BUILD-STATUS.md), [docs/TESTING.md](docs/TESTING.md), and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for verified checks and limitations.
