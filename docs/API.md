# API

Base path: `/api`. JSON requests. Authenticated routes accept `Authorization: Bearer <accessToken>`.

| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/register` | Create account |
| POST | `/auth/login` | Login; sets HTTP-only refresh cookie |
| POST | `/auth/refresh` | Rotate refresh token |
| POST | `/auth/logout` | Revoke refresh token |
| GET | `/auth/me` | Current user |
| GET/PATCH | `/users/me` | Read/update profile |
| POST | `/rooms` | Create room with one participant ID |
| GET | `/rooms` | List rooms |
| GET | `/rooms/:id` | Read authorized room |
| GET | `/rooms/:id/drawing` | Load drawing operation log |
| GET | `/rooms/:id/history` | Read earlier operations |
| POST | `/rooms/:id/snapshot` | Reserved; returns 501 until object storage snapshots are configured |
| GET/POST | `/rooms/:id/messages` | Read/send room messages |
| GET | `/health` | Health check |

The initial connection/invitation endpoints, device registration endpoints, attachment endpoints and password-reset workflow are not implemented yet.
