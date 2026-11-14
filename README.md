# ConnectDraw

ConnectDraw is a browser-based collaborative drawing and chat app. People pair in a private room,
draw together on a shared canvas, see presence updates, and exchange messages. The React client is
also a Progressive Web App (PWA) with install support and an offline app shell.

## Project structure

```text
.
|-- apps/
|   |-- client/                 React, Vite, canvas, chat UI, and PWA assets
|   |   |-- public/             Manifest, service worker, offline page, and icons
|   |   `-- src/
|   |       |-- canvas/         Shared drawing canvas and coordinate tests
|   |       |-- components/     Reusable UI, including PWA install controls
|   |       |-- services/       HTTP client
|   |       `-- stores/         Client session state
|   `-- server/                 Express API and Socket.IO server
|       `-- src/
|           |-- config/         Environment configuration
|           |-- middleware/     Authentication middleware
|           |-- models/         MongoDB/Mongoose models
|           |-- routes/         HTTP API routes
|           `-- sockets/        Realtime collaboration events
|-- packages/
|   `-- shared-types/           Types shared by the client and server
|-- docs/                       Architecture, deployment, PWA, and testing notes
|-- Dockerfile                  Production image for the combined web app and server
|-- docker-compose.yml          Server and MongoDB development/deployment stack
`-- .env.example                Environment variable template
```

The client and server are npm workspaces. In production, the Express server serves the built
client files, HTTP API, and Socket.IO from the same origin. Vercel/serverless deployment is not
part of this project setup.

## Requirements

- Node.js 22 or newer and npm 10 or newer
- MongoDB 7 or newer, or Docker with Docker Compose

## Local development

1. Install dependencies from the repository root:

   ```sh
   npm install
   ```

2. Create a local environment file and replace the example JWT secrets:

   ```sh
   cp .env.example .env
   ```

3. Start MongoDB, then start the client and API:

   ```sh
   npm run dev
   ```

4. Open [http://localhost:5173](http://localhost:5173).

Vite serves the development client and proxies `/api` and `/socket.io` to the Express server at
`http://localhost:4000`.

## Production with Docker Compose

Create `.env` from `.env.example`, configure strong JWT secrets, then run:

```sh
docker compose up --build
```

Open [http://localhost:8080](http://localhost:8080). Compose runs MongoDB and a single Express
service. The root `Dockerfile` builds the shared types, client, and server, then packages the
client's static files with the server. MongoDB data is stored in the `mongo_data` volume.

Set `DOCKER_CLIENT_ORIGIN` to the exact public origin if it differs from
`http://localhost:8080`. To stop the services, run `docker compose down`. To also remove the
database volume, run `docker compose down -v`.

### Running the production build without Docker

After configuring the environment and providing a reachable MongoDB instance:

```sh
npm run build
```

Run the server with `NODE_ENV=production` and the required environment variables. It serves the
client from `apps/client/dist` and listens on `PORT` (default `4000`). Put production deployments
behind HTTPS; secure refresh cookies and PWA service workers require a secure origin.

## Environment variables

Copy `.env.example` for local development. Set production secrets through the deployment
environment rather than committing them.

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | Runtime mode: `development`, `test`, or `production` |
| `PORT` | Express/Socket.IO listening port; defaults to `4000` |
| `CLIENT_ORIGIN` | Exact browser origin allowed by CORS and Socket.IO |
| `DOCKER_CLIENT_ORIGIN` | Docker Compose override for the public/browser origin |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_ACCESS_SECRET` | Secret used to sign short-lived access tokens |
| `JWT_REFRESH_SECRET` | Reserved refresh-token signing secret; refresh tokens are currently random opaque values stored as hashes |
| `COOKIE_SECURE` | Set to `true` when serving over HTTPS |
| `VITE_API_URL` | Client API base path; defaults to the same-origin `/api` |

## Build, typecheck, and tests

Run from the repository root:

```sh
npm run build
npm run typecheck
npm test
```

The client build is written to `apps/client/dist`; the server build is written to
`apps/server/dist`. The build script compiles shared types and the client before the server.

For a local production-mode PWA preview, build the client and run:

```sh
npm run build -w apps/client
npm run preview -w apps/client
```

Then open [http://localhost:4173](http://localhost:4173). The Vite preview is for checking the
client shell; use the combined production server to test API and Socket.IO behavior.

## PWA behavior

The PWA manifest, root-scoped service worker, offline page, and install icons are in
`apps/client/public`. The service worker caches the app shell and static assets, not authenticated
API data or Socket.IO traffic. Drawing, chat, authentication, and room data need a network
connection.

Browser install prompts vary. Chromium browsers may provide an in-app install prompt; Safari and
some other browsers use the browser's own install or "Add to Home Screen" menu. See
[docs/PWA.md](docs/PWA.md) for install and service-worker details.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Deployment](docs/DEPLOYMENT.md)
- [PWA](docs/PWA.md)
- [Testing](docs/TESTING.md)

## Current limitations

The current implementation provides account registration and login, profile settings, private
rooms, realtime presence, collaborative drawing, room chat, and a PWA shell. It is not a
production-certified release. Advanced collaborative undo/rebase, drawing-log compaction,
attachments, read receipts, push notifications, and a full two-browser end-to-end suite are not
implemented.
