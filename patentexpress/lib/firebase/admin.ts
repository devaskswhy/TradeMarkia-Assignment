// SERVER-SIDE ONLY — Firebase Admin SDK.
// Import only in Route Handlers, Server Actions, or Server Components.
// Never import in client components — this code never runs in the browser.

import {
    App,
    cert,
    getApp,
    getApps,
    initializeApp,
    ServiceAccount,
} from "firebase-admin/app";
import { Auth, getAuth } from "firebase-admin/auth";
import { Firestore, getFirestore } from "firebase-admin/firestore";

// ─── Singleton Initialization ─────────────────────────────────────────────────

function createAdminApp(): App {
    // Return existing instance to avoid re-initialization across hot reloads
    if (getApps().length > 0) return getApp();

    const serviceAccountEnv = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;

    if (serviceAccountEnv) {
        // Parse the JSON string stored in the env var
        const serviceAccount = JSON.parse(serviceAccountEnv) as ServiceAccount;

        return initializeApp({
            credential: cert(serviceAccount),
            databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
        });
    }

    // Fallback: Application Default Credentials (works on GCP / Firebase Emulator)
    return initializeApp({
        projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!,
        databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL,
    });
}

// ─── Service Exports ──────────────────────────────────────────────────────────

const adminApp: App = createAdminApp();

/** Admin Auth — verify ID tokens, manage users */
export const adminAuth: Auth = getAuth(adminApp);

/** Admin Firestore — unrestricted DB access */
export const adminDb: Firestore = getFirestore(adminApp);

export { adminApp };
