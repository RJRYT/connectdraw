# QA and verification

## Local commands

Run from the repository root after installing dependencies and starting MongoDB where needed:

```bash
npm run typecheck
npm run build
npm test
```

## Implemented baseline

- TypeScript project configuration for shared types, client, and API.
- API routes for registration/login/refresh/logout, profile read/update, unique connection codes and request/accept/decline/cancel, room read/list/disconnect, drawing log read, and message history/send.
- Socket.IO authentication, room membership checks, persisted drawing operations, room chat broadcast, and typing events.
- Browser canvas coordinate conversion and drawing controls.
- PWA manifest, PNG icon set, service-worker registration, app-shell caching, static asset caching, and offline navigation fallback.

## PWA acceptance checks

Use `docs/PWA.md` for the full checklist. At minimum, test manifest parsing, icon retrieval, service-worker scope, offline app-shell reopening, exclusion of `/api/` and `/socket.io/` from caches, install behavior, and update activation on Chrome/Edge plus the actual target mobile browsers.

## Known gaps / not yet verified

- No full automated two-browser E2E suite is included.
- No automated React component suite currently covers every UI interaction.
- Blocking workflow is not implemented.
- Live stroke batching, missing-operation delta recovery, full replay recovery, and actor-aware/rebased collaborative undo/redo are incomplete. Operation ordering is serialized only within one server process.
- Drawing snapshot generation/compaction, object storage, attachments, read receipts, and web push notifications are not implemented.
- Offline support is limited to the static app shell and assets; there is no offline auth, local room persistence, or queued write replay.
- Production security review, load testing, backup/restore testing, and deployment verification are not performed.

Do not infer production readiness from a successful frontend build. Verify the collaboration workflow and deployment on the actual target browsers.
