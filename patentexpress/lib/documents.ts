/**
 * lib/documents.ts
 * ─────────────────
 * Firestore data layer for SpreadsheetDoc metadata.
 *
 * Why Firestore (not RTDB) for document metadata?
 * ─────────────────────────────────────────────────
 * Firestore supports rich querying (array-contains, orderBy, compound
 * indexes) which we need for "fetch all docs where collaborators includes
 * userId, sorted by updatedAt". RTDB has no server-side query capability
 * beyond simple key ranges, making collaborator-based queries impossible
 * without downloading every user's documents client-side.
 */

import {
    arrayUnion,
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    onSnapshot,
    orderBy,
    query,
    serverTimestamp,
    setDoc,
    Timestamp,
    type Unsubscribe,
    updateDoc,
    where,
} from "firebase/firestore";
import { db } from "@/lib/firebase/client";
import type { SpreadsheetDoc } from "@/lib/firebase/types";
import { v4 as uuidv4 } from "uuid";

// ─── Collection reference ─────────────────────────────────────────────────────

const DOCUMENTS_COLLECTION = "documents" as const;

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Converts a raw Firestore document snapshot into a typed SpreadsheetDoc,
 * safely coercing Firestore Timestamps to JS Dates.
 */
function toSpreadsheetDoc(
    id: string,
    data: Record<string, unknown>
): SpreadsheetDoc {
    return {
        id,
        title: (data.title as string) ?? "Untitled",
        ownerId: (data.ownerId as string) ?? "",
        collaborators: (data.collaborators as string[]) ?? [],
        createdAt:
            data.createdAt instanceof Timestamp
                ? data.createdAt.toDate()
                : new Date(data.createdAt as string | number),
        updatedAt:
            data.updatedAt instanceof Timestamp
                ? data.updatedAt.toDate()
                : new Date(data.updatedAt as string | number),
    };
}

// ─── CRUD ─────────────────────────────────────────────────────────────────────

/**
 * Creates a new spreadsheet document owned by `userId`.
 * The owner is automatically added to the `collaborators` list so the
 * `getUserDocuments` query (array-contains) picks it up.
 */
export async function createDocument(
    userId: string,
    title: string
): Promise<SpreadsheetDoc> {
    const docId = uuidv4();
    const docRef = doc(db, DOCUMENTS_COLLECTION, docId);

    const now = serverTimestamp();

    await setDoc(docRef, {
        title: title.trim() || "Untitled",
        ownerId: userId,
        collaborators: [userId],
        createdAt: now,
        updatedAt: now,
        // Grid metadata — actual cell data lives in RTDB (see lib/cells.ts)
        rowCount: 100,
        colCount: 26,
    });

    // We can't read serverTimestamp back immediately, so use Date.now() locally
    const localNow = new Date();
    const newDoc: SpreadsheetDoc = {
        id: docId,
        title: title.trim() || "Untitled",
        ownerId: userId,
        collaborators: [userId],
        createdAt: localNow,
        updatedAt: localNow,
    };

    return newDoc;
}

/**
 * Returns all documents where `userId` is in the `collaborators` array,
 * sorted by most recently updated first.
 */
export async function getUserDocuments(
    userId: string
): Promise<SpreadsheetDoc[]> {
    const q = query(
        collection(db, DOCUMENTS_COLLECTION),
        where("collaborators", "array-contains", userId),
        orderBy("updatedAt", "desc")
    );

    const snapshot = await getDocs(q);

    return snapshot.docs.map((d) =>
        toSpreadsheetDoc(d.id, d.data() as Record<string, unknown>)
    );
}

/**
 * Fetches a single document by ID.
 * Returns null if not found.
 */
export async function getDocument(
    docId: string
): Promise<SpreadsheetDoc | null> {
    try {
        const docRef = doc(db, DOCUMENTS_COLLECTION, docId);
        const snap = await getDoc(docRef);

        if (!snap.exists()) return null;

        return toSpreadsheetDoc(snap.id, snap.data() as Record<string, unknown>);
    } catch (error: any) {
        if (error?.code === "unavailable" || error?.message?.includes("offline")) {
            throw new Error("You are offline. Please check your internet connection.");
        }
        throw error;
    }
}

/**
 * Updates the title of a document and bumps `updatedAt`.
 */
export async function updateDocumentTitle(
    docId: string,
    title: string
): Promise<void> {
    const docRef = doc(db, DOCUMENTS_COLLECTION, docId);
    await updateDoc(docRef, {
        title: title.trim() || "Untitled",
        updatedAt: serverTimestamp(),
    });
}

/**
 * Hard-deletes a document from Firestore.
 * NOTE: This does NOT delete the corresponding RTDB cell data — call
 * `deleteCells(docId)` from lib/cells.ts in conjunction with this.
 */
export async function deleteDocument(docId: string): Promise<void> {
    const docRef = doc(db, DOCUMENTS_COLLECTION, docId);
    await deleteDoc(docRef);
}

/**
 * Grants access to `userId` by adding them to the `collaborators` array.
 * Uses `arrayUnion` so it's safe to call even if the user is already listed.
 */
export async function addCollaborator(
    docId: string,
    userId: string
): Promise<void> {
    const docRef = doc(db, DOCUMENTS_COLLECTION, docId);
    await updateDoc(docRef, {
        collaborators: arrayUnion(userId),
        updatedAt: serverTimestamp(),
    });
}

/**
 * Bumps the `updatedAt` timestamp on a document.
 * Call this after any significant change to cell data so the dashboard
 * sort order stays accurate.
 */
export async function touchDocument(docId: string): Promise<void> {
    const docRef = doc(db, DOCUMENTS_COLLECTION, docId);
    await updateDoc(docRef, { updatedAt: serverTimestamp() });
}

/**
 * Real-time listener for all documents where userId is a collaborator.
 * Pushes the full sorted list to `callback` on every Firestore change.
 * Returns an unsubscribe function — call it in useEffect cleanup.
 *
 * ```ts
 * useEffect(() => {
 *   return subscribeToUserDocuments(uid, setDocs, setError);
 * }, [uid]);
 * ```
 */
export function subscribeToUserDocuments(
    userId: string,
    callback: (docs: SpreadsheetDoc[]) => void,
    onError?: (err: Error) => void
): Unsubscribe {
    if (!userId) {
        onError?.(new Error("[subscribeToUserDocuments] userId is required."));
        return () => undefined;
    }

    const q = query(
        collection(db, DOCUMENTS_COLLECTION),
        where("collaborators", "array-contains", userId),
        orderBy("updatedAt", "desc")
    );

    return onSnapshot(
        q,
        (snapshot) => {
            const docs = snapshot.docs.map((d) =>
                toSpreadsheetDoc(d.id, d.data() as Record<string, unknown>)
            );
            callback(docs);
        },
        (err) => {
            console.error("[subscribeToUserDocuments]", err);
            onError?.(err);
        }
    );
}

