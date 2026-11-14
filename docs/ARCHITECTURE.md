# Architecture

The repository is an npm workspace monorepo. `apps/client` owns the browser/Capacitor UI and canvas renderer; `apps/server` owns HTTP APIs, persistence and authenticated Socket.IO events; `packages/shared-types` defines the cross-process drawing protocol. MongoDB stores users, rooms, operations, messages and refresh-token hashes. The server is authoritative for operation ordering: each accepted operation increments the room version and receives a monotonically increasing sequence number.

## Drawing flow

Pointer input is converted to normalized [0,1] coordinates relative to the canvas CSS box. The canvas uses device-pixel-ratio backing dimensions and redraws with requestAnimationFrame-friendly browser paint scheduling (current renderer redraws on input; a dedicated render queue is a follow-up optimization). Local strokes are painted immediately and emitted as a stroke operation when the pointer ends. The server validates membership and operation shape, persists the operation, advances room version, and broadcasts it to room members. Remote clients render received operations. On connection the client fetches the persisted operation log.

## Collaboration policy

Operations are ordered by server sequence and persisted uniquely by operation ID and `(roomId, seq)`. The current undo action is a local visual undo followed by a room broadcast marker; it is **not yet a true collaborative inverse-operation implementation**. Clear is room-wide and requires browser confirmation. Before production, implement actor-scoped undo/rebase semantics and atomic operation sequencing under concurrent multi-instance load.

## Scaling

Redis and the Socket.IO Redis adapter are dependencies/configuration placeholders; the adapter is not yet wired into the server bootstrap. The current API uses MongoDB as the source of truth. For horizontal scale, add Redis adapter initialization, distributed sequence allocation (transaction/counter), and idempotent retry handling.

## Security boundaries

HTTP routes and socket joins/operations check authenticated room membership. Access JWTs are short-lived; refresh tokens are random, stored as SHA-256 hashes, rotated, and transported in HTTP-only cookies. Production deployment must enforce HTTPS, exact CORS origins, secure cookies, secret rotation, stronger abuse controls, and review the room creation/invitation lifecycle.
