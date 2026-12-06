import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { connectAuthEmulator } from 'firebase/auth';
import { connectFirestoreEmulator } from 'firebase/firestore';
import { connectStorageEmulator } from 'firebase/storage';

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export function isFirebaseConfigured() {
  return Boolean(config.apiKey && config.authDomain && config.projectId && config.appId);
}

export function getFirebaseApp() {
  if (!isFirebaseConfigured()) throw new Error('Firebase setup is incomplete. Add the public Firebase app configuration to the environment.');
  return getApps().length ? getApp() : initializeApp({
    ...config,
  });
}

let authEmulatorConnected = false;
let firestoreEmulatorConnected = false;
let storageEmulatorConnected = false;

export function getFirebaseAuth() {
  const auth = getAuth(getFirebaseApp());
  if (process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === 'true' && !authEmulatorConnected) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings:true });
    authEmulatorConnected = true;
  }
  return auth;
}

export function getFirebaseDb() {
  const db = getFirestore(getFirebaseApp());
  if (process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === 'true' && !firestoreEmulatorConnected) {
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    firestoreEmulatorConnected = true;
  }
  return db;
}

export function getFirebaseStorage() {
  const storage = getStorage(getFirebaseApp());
  if (process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === 'true' && !storageEmulatorConnected) {
    connectStorageEmulator(storage, '127.0.0.1', 9199);
    storageEmulatorConnected = true;
  }
  return storage;
}
