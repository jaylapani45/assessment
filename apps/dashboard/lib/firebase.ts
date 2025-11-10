import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { getFirestore, Firestore } from 'firebase/firestore';
import { getAuth, signInAnonymously, onAuthStateChanged, Auth } from 'firebase/auth';

/**
 * Firebase client configuration for the dashboard
 */
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

// Fail-fast validation: make it obvious when the required NEXT_PUBLIC env is missing.
const resolvedProjectId = firebaseConfig.projectId;
// Log the resolved project id so devs can see what the client received at runtime
// (this shows up in the browser console when the firebase module is imported)
// eslint-disable-next-line no-console
console.info('Resolved NEXT_PUBLIC_FIREBASE_PROJECT_ID:', resolvedProjectId);
if (!resolvedProjectId) {
  // Throwing here prevents the dashboard from initializing Firebase with project=undefined
  // and surfaces a clear actionable error to the developer.
  const hint = 'Set NEXT_PUBLIC_FIREBASE_PROJECT_ID in the dashboard app environment (e.g. apps/dashboard/.env.local)';
  // In development log the helpful message and throw
  // This will make the root cause visible in server console and browser devtools (Next.js injects env at build/runtime).
  // eslint-disable-next-line no-console
  console.error('Missing NEXT_PUBLIC_FIREBASE_PROJECT_ID — Firebase cannot initialize. ' + hint);
  throw new Error('NEXT_PUBLIC_FIREBASE_PROJECT_ID is not set. ' + hint);
}

/**
 * Initialize Firebase app (singleton pattern)
 */
let app: FirebaseApp;
let db: Firestore;
let auth: Auth | null = null;
// Promise that resolves once auth state has been checked and anonymous sign-in attempted (browser only).
let authReady: Promise<void> = Promise.resolve();

if (!getApps().length) {
  app = initializeApp(firebaseConfig);
  db = getFirestore(app);
} else {
  app = getApps()[0];
  db = getFirestore(app);
}

// Initialize client auth in browser only
if (typeof window !== 'undefined') {
  try {
    auth = getAuth(app);
    authReady = new Promise((resolve) => {
      const unsub = onAuthStateChanged(auth as Auth, (user) => {
        // If not signed in, attempt anonymous sign-in (dev-friendly)
        if (!user) {
          signInAnonymously(auth as Auth)
            .then((cred) => {
              // eslint-disable-next-line no-console
              console.info('Anonymous sign-in successful', { uid: cred.user?.uid, isAnonymous: cred.user?.isAnonymous });
            })
            .catch((err) => {
              // log but don't throw — continue allowing server fallback if present
              // eslint-disable-next-line no-console
              console.error('Anonymous sign-in failed', err);
            })
            .finally(() => {
              resolve();
              try { unsub(); } catch (e) { /* noop */ }
            });
        } else {
          // eslint-disable-next-line no-console
          console.info('Auth state found', { uid: user.uid, isAnonymous: user.isAnonymous });
          resolve();
          try { unsub(); } catch (e) { /* noop */ }
        }
      });
      // safety: resolve after a short timeout in case onAuthStateChanged doesn't fire
      setTimeout(() => {
        resolve();
      }, 3000);
    });
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error('Failed to initialize Firebase Auth', e);
    auth = null;
    authReady = Promise.resolve();
  }
}

export { app, db, auth, authReady };
