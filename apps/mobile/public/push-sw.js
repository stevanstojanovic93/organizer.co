// Keep navigation on the network so the installed app loads the current web build.
self.addEventListener('fetch', (event) => {
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request));
  }
});

self.addEventListener('push', (event) => {
  if (!event.data) return;
  let message;
  try {
    message = event.data.json();
  } catch {
    return;
  }
  if (typeof message?.title !== 'string' || typeof message.body !== 'string') return;
  event.waitUntil(self.registration.showNotification(message.title, {
    body: message.body,
    icon: '/favicon.ico',
    tag: message.id,
    data: { path: message.path },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const path = event.notification.data?.path;
  const safePath = typeof path === 'string' &&
    (/^\/invite\/[0-9a-f]{64}$/.test(path) || /^\/(?:activities|tribes|organizations|chat\/(?:activity|tribe|organization))\/[0-9a-f-]{36}$/i.test(path) ||
      /^\/studio\?org=[0-9a-f-]{36}$/i.test(path) ||
      /^\/moderation\?organizationId=[0-9a-f-]{36}$/i.test(path))
    ? path : '/notifications';
  const url = new URL(safePath, self.location.origin).href;

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const samePage = windows.find((client) => client.url === url);
    if (samePage) return samePage.focus();
    return self.clients.openWindow(url);
  })());
});
