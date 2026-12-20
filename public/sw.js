// Nutrition FYP2 Marks: install-only service worker. Network always wins; nothing is cached,
// so a new deployment is picked up on the next load and marks are never read from a stale copy.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
