"use client";

import { useCallback, useEffect, useRef } from "react";
import { useSheetStore } from "@/stores/sheetStore";
import type { CellData } from "@/lib/firebase/types";

/**
 * Cell ID format: `{COL}{ROW}` — e.g. "A1", "B12", "Z100"
 * COL: uppercase A–Z | ROW: integer 1–100
 */
interface CellProps {
    cellId: string;
    data: CellData | undefined;
    isSelected: boolean;
    isEditing: boolean;
    /** Called when the user commits a new value (Enter / blur). */
    onCommit: (cellId: string, value: string) => void;
    /** Called on click — parent handles routing to selectCell. */
    onSelect: (cellId: string) => void;
    /** Called on double-click or printable key press to enter edit mode. */
    onStartEditing: (cellId: string) => void;
}

export default function Cell({
    cellId,
    data,
    isSelected,
    isEditing,
    onCommit,
    onSelect,
    onStartEditing,
}: CellProps) {
    const inputRef = useRef<HTMLInputElement>(null);

    // Auto-focus + select-all when entering edit mode
    useEffect(() => {
        if (isEditing && inputRef.current) {
            inputRef.current.focus();
            inputRef.current.select();
        }
    }, [isEditing]);

    // ── Display value ──────────────────────────────────────────────────────
    const displayValue = data?.value ?? "";
    const editValue = data?.formula ?? data?.value ?? "";

    // ── Handlers ───────────────────────────────────────────────────────────
    const handleClick = useCallback(
        (e: React.MouseEvent) => {
            e.stopPropagation();
            onSelect(cellId);
        },
        [cellId, onSelect]
    );

    const handleDoubleClick = useCallback(
        (e: React.MouseEvent) => {
            e.stopPropagation();
            onStartEditing(cellId);
        },
        [cellId, onStartEditing]
    );

    const handleInputKeyDown = useCallback(
        (e: React.KeyboardEvent<HTMLInputElement>) => {
            if (e.key === "Enter") {
                e.preventDefault();
                onCommit(cellId, inputRef.current?.value ?? "");
            }
            if (e.key === "Escape") {
                if (inputRef.current) inputRef.current.value = editValue;
                onCommit(cellId, editValue); // no-change commit → just exits
            }
            // Propagate so Grid can handle arrow / tab navigation
            if (["Tab", "ArrowUp", "ArrowDown"].includes(e.key)) {
                onCommit(cellId, inputRef.current?.value ?? "");
            }
        },
        [cellId, editValue, onCommit]
    );

    const handleInputBlur = useCallback(() => {
        onCommit(cellId, inputRef.current?.value ?? "");
    }, [cellId, onCommit]);

    // ── Formatting styles ──────────────────────────────────────────────────
    const fmt = data?.formatted;
    const inlineStyle: React.CSSProperties = {
        fontWeight: fmt?.bold ? 700 : undefined,
        fontStyle: fmt?.italic ? "italic" : undefined,
        color: fmt?.color ?? undefined,
        backgroundColor: fmt?.bgColor ?? undefined,
    };

    // ── Classes ────────────────────────────────────────────────────────────
    const borderClass = isSelected
        ? "border-indigo-500 z-10"
        : "border-white/[0.06] hover:border-white/20";

    return (
        <div
            data-cell-id={cellId}
            className={`relative flex h-full w-full items-center border ${borderClass} select-none overflow-hidden`}
            style={{ ...inlineStyle, outline: isSelected ? "1px solid rgb(99 102 241)" : undefined }}
            onClick={handleClick}
            onDoubleClick={handleDoubleClick}
        >
            {isEditing ? (
                <input
                    ref={inputRef}
                    id={`cell-input-${cellId}`}
                    type="text"
                    defaultValue={editValue}
                    spellCheck={false}
                    onKeyDown={handleInputKeyDown}
                    onBlur={handleInputBlur}
                    className="absolute inset-0 z-20 w-full bg-gray-950 px-1.5 font-mono text-xs text-white outline-none ring-2 ring-inset ring-indigo-500"
                    style={inlineStyle}
                />
            ) : (
                <span className="block truncate px-1.5 font-mono text-xs text-gray-200">
                    {displayValue}
                </span>
            )}
        </div>
    );
}
