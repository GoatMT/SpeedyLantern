const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { FieldValue, getFirestore } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');
const { onDocumentUpdated } = require('firebase-functions/v2/firestore');
const { HttpsError, onCall } = require('firebase-functions/v2/https');

initializeApp();

const TRACK_NAMES = Object.freeze({
  'lantern-park': 'Lantern Park',
  'lantern-bay': 'Lantern Bay',
  'crystal-ridge': 'Crystal Ridge',
  'sunset-speedway': 'Sunset Speedway'
});
const GAME_URL = 'https://goatmt.github.io/SpeedyLantern/';

exports.sendRaceResultNotification = onDocumentUpdated('users/{userId}', async event => {
  const before = event.data?.before.data();
  const after = event.data?.after.data();
  if (!before || !after?.pushToken) return;

  const previousRaces = before.progress?.career?.raceHistory || [];
  const currentRaces = after.progress?.career?.raceHistory || [];
  if (currentRaces.length <= previousRaces.length) return;

  const result = currentRaces.at(-1);
  const position = Number.isInteger(result.position) ? `P${result.position}` : 'Race complete';
  const track = TRACK_NAMES[result.trackId] || 'Speedy Lantern circuit';
  const adjustment = Number(result.adjustment) || 0;
  const reward = `${adjustment >= 0 ? '+' : '−'}$${Math.abs(adjustment).toLocaleString('en-US')}`;
  const message = {
    token: after.pushToken,
    data: {
      title: 'Race results are in',
      body: `${position} · ${track} · ${reward}`,
      url: GAME_URL,
      tag: `race-${currentRaces.length}`
    },
    webpush: { headers: { Urgency: 'normal' } }
  };

  try {
    await getMessaging().send(message);
  } catch (error) {
    if (['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'].includes(error.code)) {
      await getFirestore().doc(`users/${event.params.userId}`).update({ pushToken: FieldValue.delete() });
      return;
    }
    throw error;
  }
});

exports.deleteOwnAccount = onCall(async request => {
  const userId = request.auth?.uid;
  if (!userId) throw new HttpsError('unauthenticated', 'Sign in before deleting your account.');

  const authenticatedAt = Number(request.auth.token.auth_time || 0);
  if (!authenticatedAt || Date.now() / 1000 - authenticatedAt > 600) {
    throw new HttpsError('failed-precondition', 'Please confirm your password and try again.');
  }

  await getFirestore().doc(`users/${userId}`).delete();
  try {
    await getAuth().deleteUser(userId);
  } catch (error) {
    if (error.code !== 'auth/user-not-found') {
      throw new HttpsError('internal', 'Account deletion could not finish. Please retry from the game.');
    }
  }
  return { deleted: true };
});

exports.checkFirebaseServices = onCall(async request => {
  const userId = request.auth?.uid;
  if (!userId) throw new HttpsError('unauthenticated', 'Sign in to check Firebase services.');
  const profile = await getFirestore().doc(`users/${userId}`).get();
  return { signedIn: true, cloudProfileExists: profile.exists, notificationBackend: true };
});
