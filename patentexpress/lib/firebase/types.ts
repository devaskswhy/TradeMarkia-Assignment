// ─── Cell Formatting ──────────────────────────────────────────────────────────

export interface CellFormatting {
    bold?: boolean;
    italic?: boolean;
    color?: string;    // hex, e.g. "#FF0000"
    bgColor?: string;  // hex, e.g. "#FFFF00"
}

// ─── Cell Data ────────────────────────────────────────────────────────────────

export interface CellData {
    value: string;
    formula?: string;
    formatted?: CellFormatting;
    sessionId?: string;
}

// ─── User ─────────────────────────────────────────────────────────────────────

export interface UserProfile {
    uid: string;
    displayName: string;
    /** Presence color assigned to this user (hex) */
    color: string;
    email: string;
    photoURL?: string;
}

// ─── Active Collaborator (real-time presence) ─────────────────────────────────

export interface ActiveUser {
    uid: string;
    displayName: string;
    color: string;
    /** Unix timestamp (ms) of last heartbeat */
    lastSeen: number;
    /** Cell ref currently selected, e.g. "A1" */
    selectedCell?: string;
}

// ─── Spreadsheet Document (Firestore top-level doc) ──────────────────────────

export interface SpreadsheetDoc {
    id: string;
    title: string;
    ownerId: string;
    createdAt: Date;
    updatedAt: Date;
    /** UIDs of all users who have been granted access */
    collaborators: string[];
}

// ─── Write / Save Status ─────────────────────────────────────────────────────

export interface WriteStatus {
    status: "idle" | "saving" | "saved" | "error";
    lastSaved?: Date;
}
