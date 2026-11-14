# Deployment

Docker Compose provides MongoDB, Redis, MinIO, API and static frontend/Nginx. Set production values in an external secret manager; never commit `.env`. Terminate TLS at a trusted reverse proxy/load balancer and forward WebSocket upgrade headers. Set `CLIENT_ORIGIN` to the exact HTTPS origin and `COOKIE_SECURE=true`. Configure MongoDB authentication, private MinIO buckets, signed URL issuance, firewall rules, backups, monitoring and log retention before production.

Redis adapter, MinIO SDK integration and Firebase delivery are not wired into the current runtime yet. The compose Redis/MinIO services are available for local integration work but should not be mistaken for active persistence paths.
