# QA and verification

## Implemented checks

- TypeScript compilation and production Vite/server builds are the local checks to run using `npm run typecheck` and `npm run build`.
- API includes registration/login/refresh/logout, room membership checks, operation persistence and chat persistence.
- Socket server authenticates connections, checks room membership, persists sequenced operations and broadcasts room chat/drawing events.

## Not yet verified / known gaps

- No end-to-end two-browser integration test suite is included yet.
- No automated React component tests are included yet.
- Socket.IO Redis adapter is not activated; multi-instance sequence race handling needs a transaction/counter.
- Live point batching, interpolation, missing-operation delta recovery, deduplication replay and true collaborative undo/redo are incomplete.
- Connection invitations, block workflow, password reset, device registry, push notifications, attachments, read receipts, drawing snapshot compaction and S3/MinIO uploads are incomplete.
- Android SDK/Gradle/emulator were unavailable in the build environment; no APK build, install, widget picker, offline widget or FCM test is claimed.
- Production security review, load testing, backup/restore and deployment were not performed.

Run `npm run typecheck`, `npm run build`, and `npm test` after dependency installation. Treat failures as blockers; the archive itself does not imply production certification.
