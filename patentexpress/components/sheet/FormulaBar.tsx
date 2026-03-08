"use client";

import { useCallback, useEffect, useRef } from "react";
import { useSheetStore } from "@/stores/sheetStore";

interface FormulaBarProps {
    /** Called when the user commits a new value from the formula bar. */
    onCommit: (cellId: string, value: string) => void;
}

export default function FormulaBar({ onCommit }: FormulaBarProps) {
    const selectedCell = useSheetStore((s) => s.selectedCell);
    const cells = useSheetStore((s) => s.cells);
    const startEditing = useSheetStore((s) => s.startEditing);
    const writeStatus = useSheetStore((s) => s.writeStatus);

    const inputRef = useRef<HTMLInputElement>(null);
    const rawValue = selectedCell ? (cells[selectedCell]?.formula ?? cells[selectedCell]?.value ?? "") : "";

    // Sync input value when selected cell changes
    useEffect(() => {
        if (inputRef.current) {
            inputRef.current.value = rawValue;
        }
    }, [rawValue, selectedCell]);

    const handleFocus = useCallback(() => {
        if (selectedCell) startEditing(selectedCell);
    }, [selectedCell, startEditing]);

    const handleKeyDown = useCallback(
        (e: React.KeyboardEvent<HTMLInputElement>) => {
            if (!selectedCell) return;
            if (e.key === "Enter") {
                e.preventDefault();
                const val = inputRef.current?.value ?? "";
                onCommit(selectedCell, val);
                inputRef.current?.blur();
            }
            if (e.key === "Escape") {
                if (inputRef.current) inputRef.current.value = rawValue;
                inputRef.current?.blur();
            }
        },
        [selectedCell, rawValue, onCommit]
    );

    const handleBlur = useCallback(() => {
        if (!selectedCell || !inputRef.current) return;
        const val = inputRef.current.value;
        if (val !== rawValue) {
            onCommit(selectedCell, val);
        }
    }, [selectedCell, rawValue, onCommit]);

    // ── Write status badge ─────────────────────────────────────────────────
    const statusConfig = {
        idle: null,
        saving: { label: "Saving…", cls: "text-gray-500" },
        saved: { label: "Saved", cls: "text-emerald-500" },
        error: { label: "Save failed", cls: "text-red-400" },
    } as const;

    const badge = statusConfig[writeStatus.status];

    return (
        <div className="flex h-9 shrink-0 items-center gap-0 border-b border-white/[0.06] bg-gray-900/80">
            {/* Cell reference box */}
            <div className="flex h-full w-16 shrink-0 items-center justify-center border-r border-white/[0.06] font-mono text-xs font-semibold text-gray-300 tabular-nums">
                {selectedCell ?? "—"}
            </div>

            {/* fx icon */}
            <div className="flex h-full w-9 shrink-0 items-center justify-center border-r border-white/[0.06] text-xs italic text-indigo-400">
                fx
            </div>

            {/* Value / formula input */}
            <input
                ref={inputRef}
                id="formula-bar-input"
                type="text"
                defaultValue={rawValue}
                placeholder={selectedCell ? "" : "Select a cell…"}
                disabled={!selectedCell}
                onFocus={handleFocus}
                onKeyDown={handleKeyDown}
                onBlur={handleBlur}
                spellCheck={false}
                className="h-full flex-1 bg-transparent px-3 font-mono text-xs text-gray-100 outline-none placeholder-gray-600 disabled:cursor-default disabled:text-gray-600"
            />

            {/* Write status */}
            {badge && (
                <div className={`mr-3 shrink-0 text-xs ${badge.cls}`}>{badge.label}</div>
            )}
        </div>
    );
}
