# ConnectDraw

ConnectDraw is a mobile-first shared drawing room with live operation sync and room chat. The repository contains a React/Vite client, Express/MongoDB API, Socket.IO collaboration channel, and an Android Glance widget source module.

> **Delivery status:** this is an executable engineering baseline, not a fully production-certified release. The core authenticated room, drawing-operation and text-chat paths are implemented. External integrations and the remaining acceptance criteria are itemized in `docs/TESTING.md` and `docs/ARCHITECTURE.md`. Do not deploy publicly until those items are completed and reviewed.

## Stack

- React 18, Vite, TypeScript, Tailwind CSS, Zustand, TanStack Query, React Router dependencies, Lucide
- HTML Canvas 2D / Pointer Events / normalized coordinates
- Node.js 22, Express, Socket.IO, Zod, Mongoose, MongoDB
- Android Kotlin, Jetpack Glance, WorkManager, Capacitor project configuration
- Docker Compose, Nginx, MinIO local object-storage service

## Prerequisites

Node.js 22+, npm 10+, MongoDB 7+ (or Docker), and optionally Android Studio with Android SDK 35 and JDK 21 for Android builds.

## Local setup

```bash
cp .env.example .env
npm install
npm run dev
```

The API listens on `http://localhost:4000`; Vite listens on `http://localhost:5173`. The MongoDB instance must be running and `MONGODB_URI` must point to it. Register two accounts, then use the second user's account ID to create a room from the first account.

## Docker

```bash
cp .env.example .env
# For a local compose stack, use the service DNS names in .env if needed.
docker compose up --build
```

Client: `http://localhost:8080`; API: `http://localhost:4000`. MinIO console: `http://localhost:9001` (development credentials only: minioadmin/minioadmin). Change all credentials before any shared or production environment.

## Android

Install Android Studio / SDK 35 and JDK 21. Install dependencies at repository root, then from `apps/client` run `npx cap add android` only if you need to regenerate the native Capacitor shell; the hand-authored Android source is under `android/`. Sync web assets with `npx cap sync android`, then open the Android project in Android Studio or run `gradle :app:assembleDebug` where Gradle and the SDK are installed.

The current environment used to prepare this archive did not include Android SDK/Gradle, so no APK is claimed. The Glance widget source is included, but device-picker, refresh-worker wiring, FCM delivery and deep-link end-to-end behavior still require integration and device verification; see `docs/ANDROID_WIDGET.md`.

## Environment variables

See `.env.example`. Production must set strong independent JWT secrets, HTTPS, `COOKIE_SECURE=true`, an exact `CLIENT_ORIGIN`, production MongoDB/Redis, and private object-storage credentials. Firebase service credentials are not included.

## Build and tests

```bash
npm run typecheck
npm run build
npm test
```

See `docs/TESTING.md` for implemented coverage and unverified acceptance criteria.
