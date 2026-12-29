// Rekbankens service worker: tar bara emot notiser. Ingen cache, så appen uppdateras som vanligt.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { text: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.titel || 'Rekbanken', {
    body: d.text || '', icon: '/icon-192.png', tag: d.tag, renotify: !!d.tag, data: { url: d.url || '/' }
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '/', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((lista) => {
    for (const c of lista) if (c.url.startsWith(self.location.origin) && 'focus' in c) return c.navigate(url).then((x) => (x || c).focus());
    return self.clients.openWindow(url);
  }));
});
