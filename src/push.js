import { deleteToken, getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';
import { clearPushToken, savePushToken } from './cloud-storage.js';
import { firebaseApp, WEB_PUSH_VAPID_KEY } from './firebase.js';

async function messagingClient() {
  if (!await isSupported()) throw new Error('Web notifications are not supported in this browser.');
  return getMessaging(firebaseApp);
}

export async function isRaceAlertsSupported() {
  if (!globalThis.Notification || !globalThis.navigator?.serviceWorker) return false;
  return isSupported();
}

export async function enableRaceAlerts(userId) {
  if (!globalThis.Notification || !globalThis.navigator?.serviceWorker) {
    throw new Error('This browser cannot receive web notifications.');
  }
  const permission = Notification.permission === 'default'
    ? await Notification.requestPermission()
    : Notification.permission;
  if (permission !== 'granted') throw new Error('Allow notifications in your browser to turn on race alerts.');

  const workerUrl = new URL('firebase-messaging-sw.js', document.baseURI);
  const registration = await navigator.serviceWorker.register(workerUrl.href);
  const messaging = await messagingClient();
  const token = await getToken(messaging, { vapidKey: WEB_PUSH_VAPID_KEY, serviceWorkerRegistration: registration });
  if (!token) throw new Error('Firebase did not return a notification registration token.');
  await savePushToken(userId, token);
  return token;
}

export async function disableRaceAlerts(userId) {
  try {
    const messaging = await messagingClient();
    await deleteToken(messaging);
  } finally {
    await clearPushToken(userId);
  }
}

export async function subscribeToRaceAlerts(handler) {
  const messaging = await messagingClient();
  return onMessage(messaging, handler);
}
