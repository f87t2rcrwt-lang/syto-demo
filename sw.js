/**
 * Service Worker для СЫТО: локальные уведомления + кэш оболочки PWA.
 * Прототип: push-уведомления через показ Notification (без push-сервера),
 * плюс базовый cache-first для статики.
 *
 * В продакшн добавится Web Push API (VAPID-ключи, push-подписка, сервер).
 */

const CACHE_NAME = 'syto-v1';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(['./', '/syto-demo/logo.svg', '/syto-demo/manifest.webmanifest']).catch(() => null)
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Network-first для HTML, cache-first для статики
  if (req.mode === 'navigate' || req.headers.get('accept')?.includes('text/html')) {
    event.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => null);
        return res;
      }).catch(() => caches.match(req).then((r) => r || caches.match('./')))
    );
    return;
  }
  event.respondWith(
    caches.match(req).then((cached) => cached || fetch(req).then((res) => {
      // кэшируем только успешные GET
      if (res.ok && res.status === 200) {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => null);
      }
      return res;
    }).catch(() => cached))
  );
});

// Push от сервера (для будущего Web Push API) — пока локальные уведомления
self.addEventListener('push', (event) => {
  let data = { title: 'СЫТО', body: 'Напоминание от приложения' };
  try {
    if (event.data) data = event.data.json();
  } catch { /* fallback на дефолт */ }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: '/syto-demo/logo.svg',
      badge: '/syto-demo/logo.svg',
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsArr) => {
      for (const c of clientsArr) {
        if ('focus' in c) return c.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow('./');
    })
  );
});
