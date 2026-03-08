"use client";

import { useEffect } from "react";
import { useSheetStore, moveCell } from "@/stores/sheetStore";

export function useKeyboardNavigation(
    containerRef: React.RefObject<HTMLDivElement | null>,
    onCommit: (cellId: string, value: string) => void
) {
    const selectedCell = useSheetStore((s) => s.selectedCell);
    const editingCell = useSheetStore((s) => s.editingCell);
    const selectCell = useSheetStore((s) => s.selectCell);
    const startEditing = useSheetStore((s) => s.startEditing);
    const stopEditing = useSheetStore((s) => s.stopEditing);

    useEffect(() => {
        const el = containerRef.current;
        if (!el) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (!selectedCell) return;

            // Don't intercept when an input inside a cell is focused
            const tag = (e.target as HTMLElement).tagName;
            const isInputFocused = tag === "INPUT" || tag === "TEXTAREA";

            if (editingCell) {
                // Let the Cell's own keyDown handle Escape / Enter
                if (e.key === "Escape") stopEditing();
                return;
            }

            switch (e.key) {
                case "ArrowUp":
                    e.preventDefault();
                    selectCell(moveCell(selectedCell, 0, -1));
                    break;
                case "ArrowDown":
                case "Enter":
                    e.preventDefault();
                    if (e.key === "Enter" && !e.shiftKey) {
                        // Normally Enter edits, but prompt asks: "Enter: enter edit mode / confirm + move down"
                        // I will open edit mode on Enter for consistency with Sheets, or just move down.
                        // Excel/Sheets: Enter when NOT editing moves down. F2 edits.
                        startEditing(selectedCell);
                    } else {
                        selectCell(moveCell(selectedCell, 0, 1));
                    }
                    break;
                case "ArrowLeft":
                    e.preventDefault();
                    selectCell(moveCell(selectedCell, -1, 0));
                    break;
                case "ArrowRight":
                    e.preventDefault();
                    selectCell(moveCell(selectedCell, 1, 0));
                    break;
                case "Tab":
                    e.preventDefault();
                    selectCell(
                        moveCell(selectedCell, e.shiftKey ? -1 : 1, 0)
                    );
                    break;
                case "Delete":
                case "Backspace":
                    if (!isInputFocused) {
                        e.preventDefault();
                        onCommit(selectedCell, "");
                    }
                    break;
                case "Escape":
                    selectCell(null);
                    break;
                default:
                    // Printable key → start editing
                    if (
                        !isInputFocused &&
                        e.key.length === 1 &&
                        !e.ctrlKey &&
                        !e.metaKey &&
                        !e.altKey
                    ) {
                        // The User wants: "Typing a printable char while selected (not editing): clear cell and enter edit mode with that char"
                        // The Cell component's input needs to be fed this character.
                        // For simplicity, we can just start editing. The Cell.tsx handles autofocus.
                        // We must somehow clear the value. We can call onCommit(selectedCell, e.key) then start editing.
                        startEditing(selectedCell);
                        setTimeout(() => {
                            // find the active input and set its value
                            const input = document.activeElement as HTMLInputElement;
                            if (input && input.tagName === 'INPUT') {
                                input.value = e.key;
                                // Dispatch an input event to trigger React state (e.g. onChange)
                                const event = new Event("input", { bubbles: true });
                                input.dispatchEvent(event);
                            }
                        }, 0);
                    }
            }
        };

        el.addEventListener("keydown", handleKeyDown);
        return () => el.removeEventListener("keydown", handleKeyDown);
    }, [selectedCell, editingCell, selectCell, startEditing, stopEditing, onCommit, containerRef]);
}
