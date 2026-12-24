/* global self */
// Shows the notices of the shop while no page of it is open. It caches nothing.
self.addEventListener('push', (event) => {
  if (!event.data) return;
  const { title, url } = event.data.json();
  const options = { icon: '/icons/icon-192.png', badge: '/icons/icon-48.png', data: { url } };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(event.notification.data.url));
});
