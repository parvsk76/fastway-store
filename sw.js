/* Fastway service worker: used only to display optional reminder notifications. No caching, no offline behaviour. */
self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(self.clients.claim());
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var rawUrl = (event.notification && event.notification.data && event.notification.data.url) || '/';
  var targetUrl = rawUrl;
  try {
    targetUrl = new URL(rawUrl, self.location.origin).href;
  } catch (_) {}

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(function (list) {
        for (var i = 0; i < list.length; i++) {
          var client = list[i];
          if (client && client.url === targetUrl && typeof client.focus === 'function') {
            return client.focus();
          }
        }
        if (self.clients && typeof self.clients.openWindow === 'function') {
          return self.clients.openWindow(targetUrl);
        }
        return null;
      })
      .catch(function () {
        if (self.clients && typeof self.clients.openWindow === 'function') {
          return self.clients.openWindow(targetUrl);
        }
        return null;
      })
  );
});
