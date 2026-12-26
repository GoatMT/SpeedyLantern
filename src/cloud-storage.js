import { deleteField, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { getFirestore } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { firebaseApp } from './firebase.js';

const firestore = getFirestore(firebaseApp);

const profileRef = userId => doc(firestore, 'users', userId);

export async function loadCloudProgress(userId) {
  const snapshot = await getDoc(profileRef(userId));
  return snapshot.exists() ? snapshot.data().progress || null : null;
}

export async function saveCloudProgress(userId, progress) {
  await setDoc(profileRef(userId), { progress, updatedAt: serverTimestamp() }, { merge: true });
}

export async function savePushToken(userId, token) {
  await setDoc(profileRef(userId), { pushToken: token, updatedAt: serverTimestamp() }, { merge: true });
}

export async function clearPushToken(userId) {
  await setDoc(profileRef(userId), { pushToken: deleteField(), updatedAt: serverTimestamp() }, { merge: true });
}

export async function deleteCloudAccount() {
  const deleteAccount = httpsCallable(getFunctions(firebaseApp), 'deleteOwnAccount');
  return deleteAccount();
}

export async function checkFirebaseServices() {
  const check = httpsCallable(getFunctions(firebaseApp), 'checkFirebaseServices');
  const result = await check();
  return result.data;
}
