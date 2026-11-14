# Database

MongoDB is the only required runtime data service in the web-only configuration. Mongoose schemas currently define `users`, `rooms`, `drawingoperations`, `messages`, and `refreshtokens`. Unique indexes protect username/email, operation IDs, and per-room sequence numbers. Refresh-token documents use a MongoDB TTL index.

Room participants are currently capped at two by the room-creation route. Connections/invitations, drawing snapshots, attachment metadata, notification preferences, and read receipts do not yet have complete schemas or workflows.

Configure MongoDB authentication, restricted network access, automated backups, restore drills, and index verification before production use. Drawing operations and chat text are persisted directly in MongoDB; no external object-storage service is configured.
