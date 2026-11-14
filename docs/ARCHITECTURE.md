# Architecture

ConnectDraw is a web-only npm workspace monorepo. `apps/client` is a React/Vite PWA and canvas renderer; `apps/server` owns HTTP APIs, MongoDB persistence, authenticated Socket.IO events, and serves the production client build; `packages/shared-types` defines cross-process drawing types. The runtime infrastructure is intentionally limited to the Express application and MongoDB. There is no native mobile app, Capacitor bridge, widget, Redis, or MinIO service.

## Runtime topology

- Browser/PWA → same-origin `/api` → Express API
- Browser/PWA → same-origin `/socket.io` (WebSocket with polling fallback) → Socket.IO server
- Express and Socket.IO → MongoDB for users, rooms, drawing operations, messages, and refresh-token hashes
- In production, Express serves the compiled Vite app and handles `/api/` and `/socket.io/` on the same origin

In local development, Vite proxies `/api` and `/socket.io` to `localhost:4000`. The production server image contains both the compiled frontend and API; Docker Compose exposes that single service on port `8080`. The browser uses same-origin URLs in both environments.

## Drawing flow

Pointer input is converted to normalized [0,1] coordinates relative to the canvas CSS box. The canvas uses device-pixel-ratio backing dimensions. Local strokes are painted immediately and emitted as a drawing operation on pointer-up. The server verifies room membership, persists the operation, advances the room version, and broadcasts it to room participants. On connection, the client fetches the persisted operation log.

## Collaboration policy and current limitations

Operations use unique operation IDs and an atomically incremented per-room sequence. The server serializes writes per room within each process, stores an operation before broadcasting, and treats retries of an existing operation ID as idempotent. Cross-process event ordering and full replay recovery still need work before horizontal scaling.

Undo and redo operations are broadcast to both participants and update each client's shared stroke stack, but are not actor-scoped or rebased against concurrent edits. Room clear is a room-wide, irreversible action guarded by a browser confirmation; it removes older drawing history from the API and resets both clients' undo/redo stacks. Live point batching, missing-operation delta recovery, snapshot generation/compaction, and offline write queues are not implemented.

Users receive a unique six-character alphanumeric connection code. Existing accounts without a code are assigned one during server startup. A connection request creates a shared room only after the recipient accepts it. Disconnecting deletes the shared room, its drawing operations, and its messages while retaining both accounts.

## PWA architecture

The Vite client includes a Web App Manifest and a root-scoped service worker. The worker precaches the web app shell, uses network-first navigation with cached-shell fallback, and caches same-origin static resources. It never caches `/api/` or `/socket.io/`; authenticated messages, drawing data, and real-time events remain server-driven and require connectivity. See `docs/PWA.md`.

## Persistence

MongoDB is the only required runtime data service. The drawing operation log and text messages are stored in MongoDB. There is no S3-compatible object storage in this simplified web-only configuration; drawing snapshot/object-storage export is not configured. Large uploads/attachments are not implemented.

## Security boundaries

HTTP routes and socket room joins/operations check authenticated room membership. Access JWTs are short-lived; refresh tokens are random opaque values stored as SHA-256 hashes and transported in HTTP-only cookies. Production deployment must enforce HTTPS, exact CORS origins, secure cookies, secret rotation, abuse controls, MongoDB backups, and an independent security review.
