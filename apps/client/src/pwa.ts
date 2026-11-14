export async function registerPwaServiceWorker(): Promise<void> {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

  try {
    await navigator.serviceWorker.register('/service-worker.js', { scope: '/' });
  } catch (error) {
    // The website remains usable if service-worker registration is unavailable.
    console.error('ConnectDraw service worker registration failed:', error);
  }
}
