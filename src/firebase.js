import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';

// Firebase web configuration is public app metadata. Access is enforced by Auth and Firestore rules.
export const firebaseConfig = Object.freeze({
  apiKey: 'AIzaSyBmIXa3wtRNMV_1tDRGhRxRrEz1imykUOk',
  authDomain: 'speedy-lantern.firebaseapp.com',
  projectId: 'speedy-lantern',
  storageBucket: 'speedy-lantern.firebasestorage.app',
  messagingSenderId: '487052932635',
  appId: '1:487052932635:web:ef8352550288769a0beabe'
});

export const firebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const firebaseAuth = getAuth(firebaseApp);

export const WEB_PUSH_VAPID_KEY =
  'BJYxB2fT-XVKfizmtHHLT1Uz9Lq6c4Hgp-9s7N4S0Cq9U2AT683jqTVeclBnQVrUZylH7d_clTy7hpLMVILaawo';
