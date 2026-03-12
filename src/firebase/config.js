import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore, initializeFirestore } from 'firebase/firestore';
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyBagDDYNmWhXumKnxgeAMEbKvw8Kt9_HCk",
  authDomain: "pypypypy-3d66c.firebaseapp.com",
  projectId: "pypypypy-3d66c",
  storageBucket: "pypypypy-3d66c.firebasestorage.app",
  messagingSenderId: "1054273610226",
  appId: "1:1054273610226:web:8d6470c13f0ac12c0f4b6b"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

function getDb() {
  try {
    const cap = window.Capacitor;
    if (cap?.isNativePlatform?.()) {
      return initializeFirestore(app, { experimentalForceLongPolling: true });
    }
  } catch (_) {}
  return getFirestore(app);
}
export const db = getDb();

export const storage = getStorage(app);
