/**
 * stores/sheetStore.ts
 * ─────────────────────
 * Zustand store for the active spreadsheet.
 *
 * Cell ID format: `{COL}{ROW}` (always uppercase column letter + 1-indexed row)
 * Examples: "A1", "B12", "Z100"
 * - COL: single uppercase letter A–Z (columns 1–26)
 * - ROW: integer 1–100 (extensible)
 */

import { create } from "zustand";
import type { CellData, WriteStatus } from "@/lib/firebase/types";

// ─── Helpers (exported for use in Grid / Cell) ────────────────────────────────

/** Parse a cellId like "B12" → { col: 1, row: 11 } (0-indexed). */
export function parseCell(cellId: string): { col: number; row: number } {
    const col = cellId.charCodeAt(0) - 65; // "A" → 0
    const row = parseInt(cellId.slice(1), 10) - 1; // "1" → 0
    return { col, row };
}

/** Build a cellId from 0-indexed col + row. */
export function makeCellId(col: number, row: number): string {
    return `${String.fromCharCode(65 + col)}${row + 1}`;
}

/** Move a cellId by (dCol, dRow), clamped to grid bounds. */
export function moveCell(
    cellId: string,
    dCol: number,
    dRow: number,
    maxCol = 25,
    maxRow = 99
): string {
    const { col, row } = parseCell(cellId);
    return makeCellId(
        Math.max(0, Math.min(maxCol, col + dCol)),
        Math.max(0, Math.min(maxRow, row + dRow))
    );
}

// ─── Store types ──────────────────────────────────────────────────────────────

interface SheetState {
    // ── Data ──
    cells: Record<string, CellData>;
    selectedCell: string | null;
    editingCell: string | null;
    writeStatus: WriteStatus;

    // ── Actions ──
    /** Write a single cell into local state (does NOT persist to Firebase). */
    setCell: (cellId: string, data: CellData) => void;
    /** Bulk-replace the entire cell map (e.g. on initial RTDB snapshot). */
    setCells: (cells: Record<string, CellData>) => void;
    /** Select a cell (clears editing). */
    selectCell: (cellId: string | null) => void;
    /** Enter edit mode on the given cell (also selects it). */
    startEditing: (cellId: string) => void;
    /** Exit edit mode, optionally clearing the selection. */
    stopEditing: () => void;
    /** Update the write/save status indicator. */
    setWriteStatus: (status: WriteStatus) => void;
}

// ─── Store ────────────────────────────────────────────────────────────────────

export const useSheetStore = create<SheetState>((set) => ({
    // Initial state
    cells: {},
    selectedCell: null,
    editingCell: null,
    writeStatus: { status: "idle" },

    setCell: (cellId, data) =>
        set((state) => ({ cells: { ...state.cells, [cellId]: data } })),

    setCells: (cells) => set({ cells }),

    selectCell: (cellId) =>
        set({ selectedCell: cellId, editingCell: null }),

    startEditing: (cellId) =>
        set({ selectedCell: cellId, editingCell: cellId }),

    stopEditing: () => set({ editingCell: null }),

    setWriteStatus: (writeStatus) => set({ writeStatus }),
}));
