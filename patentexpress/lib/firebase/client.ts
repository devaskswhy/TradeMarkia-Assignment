/**
 * lib/firebase/client.ts
 * ──────────────────────
 * CLIENT-SIDE Firebase SDK (runs in the browser / Next.js client components).
 * Never import server-only modules here.
 *
 * Singleton pattern: `getApps()` prevents re-initialization on hot-reload.
 */

import { FirebaseApp, getApp, getApps, initializeApp } from "firebase/app";
import { Auth, getAuth } from "firebase/auth";
import { Firestore, getFirestore } from "firebase/firestore";
import { Database, getDatabase } from "firebase/database";

// ─── Config ───────────────────────────────────────────────────────────────────

const firebaseConfig = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY!,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN!,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET!,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID!,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID!,
    databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL!,
    measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
} as const;

// ─── Singleton Initialization ─────────────────────────────────────────────────

const app: FirebaseApp = getApps().length === 0
    ? initializeApp(firebaseConfig)
    : getApp();

// ─── Service Exports ──────────────────────────────────────────────────────────

/** Firebase Authentication instance */
export const auth: Auth = getAuth(app);

/** Cloud Firestore instance */
export const db: Firestore = getFirestore(app);

/** Firebase Realtime Database instance */
export const rtdb: Database = getDatabase(app);

export { app };
