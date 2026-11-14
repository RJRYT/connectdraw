# API

Base path: `/api`. JSON requests. Authenticated routes accept `Authorization: Bearer <accessToken>`.

| Method    | Path                  | Purpose                                                                                         |
| --------- | --------------------- | ----------------------------------------------------------------------------------------------- |
| POST      | `/auth/register`      | Create account                                                                                  |
| POST      | `/auth/login`         | Login; sets HTTP-only refresh cookie                                                            |
| POST      | `/auth/refresh`       | Rotate refresh token                                                                            |
| POST      | `/auth/logout`        | Revoke refresh token                                                                            |
| GET       | `/auth/me`            | Current user                                                                                    |
| GET/PATCH | `/users/me`           | Read/update profile                                                                             |
| POST      | `/rooms`              | Create room with one participant ID                                                             |
| GET       | `/rooms`              | List rooms                                                                                      |
| GET       | `/rooms/:id`          | Read authorized room                                                                            |
| GET       | `/rooms/:id/drawing`  | Load drawing operation log                                                                      |
| GET       | `/rooms/:id/history`  | Read earlier operations                                                                         |
| POST      | `/rooms/:id/snapshot` | Reserved; currently returns 501 because drawing snapshots are not part of the web-only baseline |
| GET/POST  | `/rooms/:id/messages` | Read/send room messages                                                                         |
| GET       | `/health`             | Health check                                                                                    |

Connection/invitation endpoints, attachment endpoints, and the password-reset workflow are not implemented yet.
