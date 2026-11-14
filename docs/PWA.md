# ConnectDraw Progressive Web App

## PWA files

| File                                              | Responsibility                                                                                                     |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `apps/client/public/manifest.webmanifest`         | App name, ID, start URL, scope, standalone display mode, theme/background colors, and icon declarations            |
| `apps/client/public/service-worker.js`            | Install/activate lifecycle, app-shell precache, runtime static-asset cache, navigation fallback, and cache cleanup |
| `apps/client/public/offline.html`                 | Minimal fallback page if the cached application document is unavailable                                            |
| `apps/client/public/icons/icon-192.png`           | Standard install icon                                                                                              |
| `apps/client/public/icons/icon-512.png`           | Large install icon                                                                                                 |
| `apps/client/public/icons/maskable-512.png`       | Maskable launcher icon for adaptive icon masks                                                                     |
| `apps/client/public/icons/apple-touch-icon.png`   | iOS/iPadOS home-screen icon                                                                                        |
| `apps/client/index.html`                          | Manifest link, theme color, viewport, Apple web-app metadata, and icon link                                        |
| `apps/client/src/pwa.ts`                          | Production-only service-worker registration                                                                        |
| `apps/client/src/components/InstallPwaButton.tsx` | Browser-native install prompt button when `beforeinstallprompt` is available                                       |

Vite copies files in `public/` to the root of the production output without hashing. The production Express server serves those files from the site root. The app must be hosted at `/` unless the manifest's `start_url`, `scope`, service-worker registration path, and asset paths are updated together.

## Manifest behavior

The manifest sets:

- `id`, `start_url`, and `scope` to `/`.
- `display` to `standalone`, with `standalone` and `minimal-ui` display overrides.
- `theme_color` to the brand indigo and `background_color` to the app's light background.
- 192px and 512px general-purpose PNG icons and a dedicated 512px `maskable` icon.
- Categories for social and productivity use.

The manifest is linked from the document head using `rel="manifest"`. The production Express server serves it with the `application/manifest+json` content type.

## Service-worker lifecycle and cache strategy

1. **Install:** precaches the root page, index document, offline fallback, manifest, app icons, and the hashed entry JavaScript/CSS files referenced by the built Vite `index.html`.
2. **Activate:** removes older ConnectDraw-owned cache versions and claims controlled clients.
3. **Navigation:** uses network-first behavior to get the latest SPA document. When offline, it falls back to the cached `index.html`, then `offline.html`.
4. **Static assets:** uses cache-first with background revalidation for same-origin scripts, styles, images, fonts, Vite assets, icons, and manifest.
5. **API and realtime:** `/api/` and `/socket.io/` are excluded. Authenticated responses, drawing operations, chat messages, and live socket traffic are never written to Cache Storage.

To invalidate old app-shell caches after a caching behavior change, increment the cache version constants near the top of `service-worker.js` (for example, `connectdraw-app-v2` and `connectdraw-runtime-v2`).

The service worker calls `skipWaiting()` during installation and `clients.claim()` during activation so the current application version can take control promptly after deployment. Deploy versioned/hashed assets alongside the updated HTML; do not overwrite an asset URL with different content while an old client may still reference it. On app startup, the client also attempts to restore the session using the HTTP-only refresh cookie; access tokens remain in memory and are not stored in localStorage.

## Install requirements

- Production deployment must use HTTPS. `localhost` is treated as a secure context for development.
- The manifest and its declared icons must be reachable without authentication.
- The service worker must be served from `/service-worker.js` to control the `/` scope.
- The user must visit the site online at least once so the browser can install the service worker and populate caches.
- Browser-specific install criteria and prompts vary. Chromium browsers may expose `beforeinstallprompt`; Safari/iOS generally uses the browser's Share menu and **Add to Home Screen** flow rather than that event.

## Installing

### Chrome / Edge on desktop or Android

1. Visit the HTTPS ConnectDraw URL.
2. Wait for the page to finish loading and the service worker to install.
3. Select the browser's **Install ConnectDraw** action, the install icon in the address bar, or the in-app **Install** button when available.
4. Confirm the browser prompt.

### Safari on iPhone or iPad

1. Open the HTTPS ConnectDraw URL in Safari.
2. Open the Share menu.
3. Choose **Add to Home Screen**.
4. Confirm the name and add it.

Safari may not expose the Chromium `beforeinstallprompt` event, so use the in-app install instructions or Safari's Share menu instead. The manifest and Apple touch icon metadata are still provided.

## Offline behavior and explicit non-goals

The service worker keeps the static web shell and previously fetched same-origin static assets available for reopening. It does **not** make collaborative drawing or chat available offline. Authentication refresh, REST APIs, room membership, drawing persistence, and Socket.IO require the server and an active network connection. No API or personal content is cached. Writes made while offline are not queued or replayed.

The application does not currently implement Web Push notifications. Browser notification permission, Push API subscriptions, VAPID key management, and server-side push delivery are separate features and are not implied by service-worker registration.

## Verification checklist

After deploying a production build over HTTPS:

1. Open DevTools → **Application** (Chrome/Edge) → **Manifest** and confirm the name, standalone display mode, and all three manifest icons load.
2. Open **Service Workers** and confirm `/service-worker.js` is registered and controls the page.
3. In the Network panel, reload once online and verify app resources load successfully.
4. Enable DevTools offline mode and reload. The SPA shell should reopen; API-driven functions should show offline/disconnected behavior rather than stale cached private data.
5. Disable offline mode and reload. The app should reconnect to the API and Socket.IO.
6. Deploy a changed service worker and verify the new cache version replaces older `connectdraw-*` caches.
7. Test browser install and standalone launch on the actual target browsers/devices.

## Troubleshooting

- **No install action:** confirm HTTPS, manifest validity, icon URLs, browser criteria, and prior service-worker installation. Some browsers do not implement `beforeinstallprompt`.
- **Service worker not updating:** hard-reload once online, inspect registration errors, and increment cache version constants when needed.
- **404 for service worker:** it must be served from `/service-worker.js` at the root; do not place it under `/src/`.
- **Manifest MIME warning:** verify the server returns `application/manifest+json` for `/manifest.webmanifest`.
- **App shell appears but data does not load offline:** expected. The service worker intentionally does not cache authenticated APIs or Socket.IO.
- **Install icon is missing:** confirm the PNGs exist at `/icons/icon-192.png`, `/icons/icon-512.png`, and `/icons/maskable-512.png` and match their declared dimensions.
