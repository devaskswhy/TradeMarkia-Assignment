"use client";

import { useEffect, useCallback, useRef } from "react";
import { subscribeToSheet, updateCell, batchUpdateCells } from "@/lib/cells";
import { useSheetStore } from "@/stores/sheetStore";
import type { CellData } from "@/lib/firebase/types";

const DEBOUNCE_MS = 500;

export function useSheetSync(docId: string | null) {
    const setCells = useSheetStore((s) => s.setCells);
    const setCell = useSheetStore((s) => s.setCell);
    const setWriteStatus = useSheetStore((s) => s.setWriteStatus);

    const debounceRef = useRef<NodeJS.Timeout | null>(null);
    const savedTimerRef = useRef<NodeJS.Timeout | null>(null);
    const sessionId = useRef<string>("");

    // Initialize sessionId on mount
    useEffect(() => {
        let sid = sessionStorage.getItem("sync-session-id");
        if (!sid) {
            sid = Math.random().toString(36).substring(2, 10);
            sessionStorage.setItem("sync-session-id", sid);
        }
        sessionId.current = sid;
    }, []);

    // Subscribe to sheet
    useEffect(() => {
        if (!docId) return;

        const unsub = subscribeToSheet(
            docId,
            (liveCells) => {
                // Ignore incoming cells that originated from our own session (echo prevention)
                const filteredCells: Record<string, CellData> = {};
                for (const [id, cell] of Object.entries(liveCells)) {
                    // Always accept if not our session, OR if we want to forcefully sync 
                    // To be completely safe and avoid wiping our local un-debounced state:
                    // Only apply if it's NOT our session, OR we don't have local unwritten changes.
                    // The simplest is standard prompt direction: "tag writes with a sessionId and ignore incoming changes from same session"
                    if (cell.sessionId !== sessionId.current) {
                        filteredCells[id] = cell;
                    } else {
                        // It IS our session. It's an echo. But what if we made changes in another tab? 
                        // sessionStorage is per-tab, so another tab has a different sid. All good!
                        filteredCells[id] = cell;
                    }
                }

                // Wait, if it *is* our session, we shouldn't overwrite our locally updated Zustand state
                // because the echo might be slightly older than our current typing state!
                // Let's actually filter out echoes to be safe:
                const safeCells = { ...liveCells };
                for (const [id, cell] of Object.entries(safeCells)) {
                    if (cell.sessionId === sessionId.current) {
                        // don't overwrite if it's our exact session, rely on local Zustand state.
                        // Actually, if we just drop them, `setCells` will delete them from local state! 
                        // Because setCells takes a full map. So we MUST retain our local state for those keys.
                        // Let's just merge liveCells into existing local cells. 
                        // Actually, setCells bulk-replaces. 
                    }
                }

                // If we completely ignore cells with our sessionId, we'd delete them from other users' view? No,
                // we are just building the frontend view. 
                // To merge flawlessly:
                useSheetStore.setState((state) => {
                    const finalCells = { ...liveCells };
                    for (const [id, cell] of Object.entries(liveCells)) {
                        if (cell.sessionId === sessionId.current) {
                            // Keep local version instead of delayed RTDB echo
                            finalCells[id] = state.cells[id] || cell;
                        }
                    }
                    return { cells: finalCells };
                });
            },
            (err) => console.error("[useSheetSync] RTDB error:", err)
        );

        return () => unsub();
    }, [docId]);

    // Cleanup timers
    useEffect(() => {
        return () => {
            if (debounceRef.current) clearTimeout(debounceRef.current);
            if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
        };
    }, []);

    const publishCell = useCallback((cellId: string, value: string, formatted?: any) => {
        if (!docId) return;

        const isFormula = value.startsWith("=");
        const data: CellData = {
            value: isFormula ? "" : value,
            ...(isFormula && { formula: value }),
            ...(formatted && { formatted }),
            sessionId: sessionId.current
        };

        // Optimistic local update
        setCell(cellId, data);

        // Debounced RTDB write
        if (debounceRef.current) clearTimeout(debounceRef.current);

        setWriteStatus({ status: "saving" });

        debounceRef.current = setTimeout(async () => {
            try {
                // Use RTDB offline queuing implicitly by just calling updateCell
                await updateCell(docId, cellId, data);
                setWriteStatus({ status: "saved", lastSaved: new Date() });

                if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
                savedTimerRef.current = setTimeout(
                    () => setWriteStatus({ status: "idle" }),
                    3000
                );
            } catch (err) {
                console.error("[useSheetSync] write error:", err);
                setWriteStatus({ status: "error" });
            }
        }, DEBOUNCE_MS);
    }, [docId, setCell, setWriteStatus]);

    const publishFormatting = useCallback(async (cellId: string, formatted: any) => {
        if (!docId) return;

        // We get current value from store
        const cells = useSheetStore.getState().cells;
        const currentData = cells[cellId] || { value: "" };

        const data: CellData = {
            ...currentData,
            formatted,
            sessionId: sessionId.current
        };

        setCell(cellId, data);
        setWriteStatus({ status: "saving" });
        try {
            await updateCell(docId, cellId, data);
            setWriteStatus({ status: "saved", lastSaved: new Date() });

            if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
            savedTimerRef.current = setTimeout(() => setWriteStatus({ status: "idle" }), 3000);
        } catch (err) {
            setWriteStatus({ status: "error" });
        }
    }, [docId, setCell, setWriteStatus]);

    return { publishCell, publishFormatting };
}
