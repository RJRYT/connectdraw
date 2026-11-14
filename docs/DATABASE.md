# Database

Mongoose schemas currently define `users`, `rooms`, `drawingoperations`, `messages`, and `refreshtokens`. Unique indexes protect username/email, operation IDs and per-room sequence numbers. Refresh-token documents expire via MongoDB TTL index. Room participants are capped at two by the room-creation route.

Connections, drawing snapshots, device registrations, attachment metadata, notification preferences and read receipts still need dedicated schemas/migrations. Configure MongoDB backups and verify index creation in deployment.
