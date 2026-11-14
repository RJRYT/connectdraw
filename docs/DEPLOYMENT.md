# Deployment

## Services

The web-only Docker Compose stack contains:

- `client`: Vite production build served by Nginx (port `8080` on the host)
- `server`: Express and Socket.IO API (port `4000` on the host)
- `mongo`: MongoDB 7 with a persistent `mongo_data` volume

No Redis, MinIO, Firebase, Android SDK, or native mobile build is used.

## Docker Compose

```bash
cp .env.example .env
# Replace JWT secrets before shared or production use.
docker compose up --build
```

Open `http://localhost:8080`. To use a different browser origin, set `DOCKER_CLIENT_ORIGIN` in the shell/environment or Compose environment to the exact origin, including scheme and port.

## Production checklist

1. Put the deployment behind HTTPS. PWA service workers require a secure context except on localhost.
2. Use strong independent JWT secrets from a secret manager.
3. Set `NODE_ENV=production` and `COOKIE_SECURE=true`.
4. Set `CLIENT_ORIGIN` or `DOCKER_CLIENT_ORIGIN` to the exact public HTTPS origin.
5. Configure MongoDB authentication, TLS/network restrictions, backups, monitoring, and retention.
6. Keep the web client and API under one origin when possible. Nginx proxies `/api/` and `/socket.io/` and forwards WebSocket upgrade headers.
7. Ensure `/service-worker.js` is served from the web root with `Cache-Control: no-cache` so updates are discovered.
8. Ensure `/manifest.webmanifest` returns `application/manifest+json` and all icon URLs return HTTP 200.
9. Smoke-test registration, login, two-user room access, drawing sync, chat, refresh cookies, and PWA installation on target browsers.

## Static web hosting

The frontend can be deployed independently as the contents of `apps/client/dist`. Configure the host to:

- Serve `index.html` for client-side navigation routes.
- Serve `service-worker.js` from `/` without long-lived immutable caching.
- Serve `/manifest.webmanifest` with its manifest MIME type.
- Proxy `/api/` and `/socket.io/` to the API origin, or build with a deliberate `VITE_API_URL` and configure appropriate credentialed CORS/cookie domains.

Same-origin API/socket proxying is strongly preferred because refresh authentication uses HTTP-only cookies.
