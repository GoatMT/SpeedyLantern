/* Firebase Messaging service worker. Keep this config in sync with src/firebase.js. */
importScripts('https://www.gstatic.com/firebasejs/13.5.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyBmIXa3wtRNMV_1tDRGhRxRrEz1imykUOk',
  authDomain: 'speedy-lantern.firebaseapp.com',
  projectId: 'speedy-lantern',
  storageBucket: 'speedy-lantern.firebasestorage.app',
  messagingSenderId: '487052932635',
  appId: '1:487052932635:web:ef8352550288769a0beabe'
});

const messaging = firebase.messaging();
messaging.onBackgroundMessage(payload => {
  const data = payload.data || {};
  const title = data.title || 'Speedy Lantern';
  self.registration.showNotification(title, {
    body: data.body || 'Your latest race update is ready.',
    icon: new URL('thumbnails/SL-03.png', self.registration.scope).href,
    tag: data.tag || 'speedy-lantern-race-result',
    data: { url: data.url || self.registration.scope }
  });
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || self.registration.scope, self.registration.scope).href;
  event.waitUntil((async () => {
    const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find(client => client.url.startsWith(self.registration.scope));
    if (existing) { await existing.focus(); return; }
    if (clients.openWindow) await clients.openWindow(target);
  })());
});
