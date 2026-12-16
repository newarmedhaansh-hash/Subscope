// Service worker: lets SUBSCOPE open and work offline once it has been loaded.
// Same-origin files are fetched from the network first (so updates show up
// immediately) and fall back to the cache when offline. Other origins
// (exchange rates, Google sign-in) are never cached.
const CACHE = 'subscope-v10';
const SHELL = [
  "./",
  "./css/styles.css",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./index.html",
  "./js/app.js",
  "./js/auth.js",
  "./js/core/advisor.js",
  "./js/core/analysis.js",
  "./js/core/billing.js",
  "./js/core/catalog.js",
  "./js/core/dates.js",
  "./js/core/entitlements.js",
  "./js/core/fx.js",
  "./js/core/ics.js",
  "./js/core/imports.js",
  "./js/core/intelligence.js",
  "./js/core/money.js",
  "./js/core/pdf.js",
  "./js/core/receipts.js",
  "./js/core/vault.js",
  "./js/i18n.js",
  "./js/notifications.js",
  "./js/store.js",
  "./js/theme.js",
  "./js/shortcuts.js",
  "./js/ui.js",
  "./js/views/advisor.js",
  "./js/views/analytics.js",
  "./js/views/calendar.js",
  "./js/views/household.js",
  "./js/views/import.js",
  "./js/views/onboarding.js",
  "./js/views/overview.js",
  "./js/views/prices.js",
  "./js/views/providers.js",
  "./js/views/reports.js",
  "./js/views/savings.js",
  "./js/views/settings.js",
  "./js/views/signin.js",
  "./js/views/subform.js",
  "./js/views/subscriptions.js",
  "./js/views/unlock.js",
  "./js/views/usage.js",
  "./manifest.webmanifest",
];

self.addEventListener('install', (e) => {
  // Cache files one by one so a single failed download can't block offline mode.
  e.waitUntil(caches.open(CACHE)
    .then((c) => Promise.allSettled(SHELL.map((u) => c.add(new Request(u, { cache: 'reload' })))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.includes('/tests/')) return;
  // 'no-cache' revalidates with the server every time, so after an update the
  // browser never mixes old and new files (which breaks module imports).
  e.respondWith(
    fetch(e.request.mode === 'navigate' ? url.href : e.request, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html')))
  );
});

// Clicking a notification opens (or focuses) SUBSCOPE.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const open = list.find((c) => c.url.startsWith(self.registration.scope));
    return open ? open.focus() : self.clients.openWindow(self.registration.scope + '#/overview');
  }));
});
