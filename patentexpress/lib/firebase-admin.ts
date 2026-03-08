/**
 * Firebase Admin SDK — SERVER SIDE ONLY
 * Never import this in client components or pages that run in the browser.
 */
import { initializeApp, getApps, cert, App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

function createAdminApp(): App {
    if (getApps().length > 0) return getApps()[0];

    // When using a service account JSON file set FIREBASE_ADMIN_PRIVATE_KEY,
    // FIREBASE_ADMIN_CLIENT_EMAIL, and FIREBASE_ADMIN_PROJECT_ID in .env.local
    // For now we initialise with Application Default Credentials (works in GCP / Firebase Emulator)
    const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY
        ? process.env.FIREBASE_ADMIN_PRIVATE_KEY.replace(/\\n/g, "\n")
        : undefined;

    if (privateKey && process.env.FIREBASE_ADMIN_CLIENT_EMAIL) {
        return initializeApp({
            credential: cert({
                projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!,
                clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL!,
                privateKey,
            }),
        });
    }

    // Fall back to Application Default Credentials (ADC)
    return initializeApp({
        projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!,
    });
}

const adminApp = createAdminApp();
const adminAuth = getAuth(adminApp);
const adminDb = getFirestore(adminApp);

export { adminApp, adminAuth, adminDb };
