/**
 * lib/cells.ts
 * ────────────
 * Firebase Realtime Database layer for spreadsheet cell data.
 *
 * ┌─────────────────────────────────────────────────────────────────────────┐
 * │  Why RTDB instead of Firestore for cell data?                          │
 * ├─────────────────────────────────────────────────────────────────────────┤
 * │  1. Write frequency: A user typing in a cell can fire 5–10 writes/sec. │
 * │     Firestore limits a single document to ~1 write/sec before          │
 * │     contention causes failures. RTDB handles thousands of writes/sec   │
 * │     to different paths with no contention.                             │
 * │                                                                        │
 * │  2. Granular patching: RTDB's `update()` lets us write ONE cell path   │
 * │     (cells/{docId}/A1) atomically without reading or rewriting the     │
 * │     entire grid. Firestore sub-documents could do this too, but each   │
 * │     cell as its own doc costs 1 document read on every sync — very     │
 * │     expensive at scale.                                                │
 * │                                                                        │
 * │  3. Real-time latency: RTDB pushes diffs over a persistent WebSocket   │
 * │     (~50–150 ms). Firestore's onSnapshot uses long-polling in some     │
 * │     environments and has higher per-event overhead.                    │
 * │                                                                        │
 * │  4. Presence: RTDB's `onDisconnect()` is the standard way to track    │
 * │     which users are currently viewing a document. Firestore has no     │
 * │     native equivalent.                                                 │
 * │                                                                        │
 * │  Summary: Firestore = metadata + queries. RTDB = hot cell data +      │
 * │  presence. The two complement each other perfectly.                   │
 * └─────────────────────────────────────────────────────────────────────────┘
 *
 * RTDB schema
 * ───────────
 * cells/
 *   {docId}/
 *     {cellRef}/           ← e.g. "A1", "B3", "Z99"
 *       value    : string  ← display value (post-formula evaluation)
 *       formula? : string  ← raw formula string, e.g. "=SUM(A1:A5)"
 *       formatted?:
 *         bold?   : boolean
 *         italic? : boolean
 *         color?  : string  ← hex
 *         bgColor?: string  ← hex
 *       updatedAt: number   ← Date.now() at write time
 *       updatedBy: string   ← uid of last writer
 *
 * presence/
 *   {docId}/
 *     {uid}/
 *       displayName : string
 *       color       : string
 *       lastSeen    : number   ← server timestamp (set via onDisconnect)
 *       selectedCell?: string  ← e.g. "B2"
 */

import {
    ref,
    set,
    update,
    remove,
    get,
    onValue,
    onDisconnect,
    serverTimestamp as rtdbServerTimestamp,
    type DatabaseReference,
    type Unsubscribe,
} from "firebase/database";
import { rtdb } from "@/lib/firebase/client";
import type { CellData, CellFormatting, ActiveUser } from "@/lib/firebase/types";

// ─── Types ────────────────────────────────────────────────────────────────────

/** Raw shape stored in RTDB for a single cell. */
interface RtdbCellPayload {
    value: string;
    formula?: string;
    formatted?: CellFormatting;
    updatedAt: number;
    updatedBy: string;
}

// ─── Path helpers ─────────────────────────────────────────────────────────────

function cellRef(docId: string, cellKey: string): DatabaseReference {
    return ref(rtdb, `cells/${docId}/${cellKey}`);
}

function docCellsRef(docId: string): DatabaseReference {
    return ref(rtdb, `cells/${docId}`);
}

function presenceRef(docId: string, uid: string): DatabaseReference {
    return ref(rtdb, `presence/${docId}/${uid}`);
}

function docPresenceRef(docId: string): DatabaseReference {
    return ref(rtdb, `presence/${docId}`);
}

// ─── Cell CRUD ────────────────────────────────────────────────────────────────

/**
 * Write a single cell. Only the fields provided are overwritten.
 */
export async function writeCell(
    docId: string,
    cellKey: string,
    data: CellData,
    updatedBy: string
): Promise<void> {
    const payload: RtdbCellPayload = {
        value: data.value,
        updatedAt: Date.now(),
        updatedBy,
        ...(data.formula !== undefined && { formula: data.formula }),
        ...(data.formatted !== undefined && { formatted: data.formatted }),
    };

    await set(cellRef(docId, cellKey), payload);
}

/**
 * Batch-write multiple cells in a single atomic RTDB update.
 * `cells` is a map of cellKey → CellData (e.g. { A1: { value: "Hello" } }).
 */
export async function writeCells(
    docId: string,
    cells: Record<string, CellData>,
    updatedBy: string
): Promise<void> {
    const now = Date.now();

    const updates: Record<string, RtdbCellPayload> = {};

    for (const [cellKey, data] of Object.entries(cells)) {
        updates[`cells/${docId}/${cellKey}`] = {
            value: data.value,
            updatedAt: now,
            updatedBy,
            ...(data.formula !== undefined && { formula: data.formula }),
            ...(data.formatted !== undefined && { formatted: data.formatted }),
        };
    }

    await update(ref(rtdb), updates);
}

/**
 * Clear a single cell (removes it from RTDB entirely).
 */
export async function clearCell(
    docId: string,
    cellKey: string
): Promise<void> {
    await remove(cellRef(docId, cellKey));
}

/**
 * Delete all cell data for a document (call when deleting the doc).
 */
export async function deleteCells(docId: string): Promise<void> {
    await remove(docCellsRef(docId));
}

/**
 * One-time fetch of all cells for a document.
 * Returns a map of cellKey → CellData.
 */
export async function fetchAllCells(
    docId: string
): Promise<Record<string, CellData>> {
    const snap = await get(docCellsRef(docId));

    if (!snap.exists()) return {};

    const raw = snap.val() as Record<string, RtdbCellPayload>;
    const result: Record<string, CellData> = {};

    for (const [key, payload] of Object.entries(raw)) {
        result[key] = {
            value: payload.value,
            ...(payload.formula !== undefined && { formula: payload.formula }),
            ...(payload.formatted !== undefined && { formatted: payload.formatted }),
        };
    }

    return result;
}

// ─── Real-time subscription ───────────────────────────────────────────────────

/**
 * Subscribe to live cell updates for a document.
 * Returns an unsubscribe function.
 *
 * `onChange` receives the full up-to-date cell map on every change.
 */
export function subscribeToCells(
    docId: string,
    onChange: (cells: Record<string, CellData>) => void
): Unsubscribe {
    const r = docCellsRef(docId);

    return onValue(r, (snap) => {
        if (!snap.exists()) {
            onChange({});
            return;
        }

        const raw = snap.val() as Record<string, RtdbCellPayload>;
        const cells: Record<string, CellData> = {};

        for (const [key, payload] of Object.entries(raw)) {
            cells[key] = {
                value: payload.value,
                ...(payload.formula !== undefined && { formula: payload.formula }),
                ...(payload.formatted !== undefined && { formatted: payload.formatted }),
            };
        }

        onChange(cells);
    });
}

// ─── Presence ─────────────────────────────────────────────────────────────────

/**
 * Register a user as active in a document.
 * Sets up onDisconnect so the presence entry is automatically removed
 * if the user's connection drops.
 */
export async function registerPresence(
    docId: string,
    user: Omit<ActiveUser, "lastSeen">
): Promise<void> {
    const r = presenceRef(docId, user.uid);

    const payload = {
        uid: user.uid,
        displayName: user.displayName,
        color: user.color,
        lastSeen: rtdbServerTimestamp(),
        ...(user.selectedCell !== undefined && { selectedCell: user.selectedCell }),
    };

    await set(r, payload);

    // Auto-remove on disconnect
    await onDisconnect(r).remove();
}

/**
 * Update the cell the user currently has selected.
 */
export async function updateSelectedCell(
    docId: string,
    uid: string,
    cellKey: string | null
): Promise<void> {
    const r = presenceRef(docId, uid);
    await update(r, {
        selectedCell: cellKey ?? null,
        lastSeen: rtdbServerTimestamp(),
    });
}

/**
 * Manually remove a user's presence entry (e.g. on voluntary sign-out).
 */
export async function removePresence(
    docId: string,
    uid: string
): Promise<void> {
    await remove(presenceRef(docId, uid));
}

/**
 * Subscribe to the live list of active users in a document.
 * Returns an unsubscribe function.
 */
export function subscribeToPresence(
    docId: string,
    onChange: (activeUsers: ActiveUser[]) => void
): Unsubscribe {
    const r = docPresenceRef(docId);

    return onValue(r, (snap) => {
        if (!snap.exists()) {
            onChange([]);
            return;
        }

        const raw = snap.val() as Record<string, ActiveUser>;
        onChange(Object.values(raw));
    });
}
