"use client";

import { useEffect, useState, useRef } from "react";
import { useSheetStore } from "@/stores/sheetStore";

const COLOR_PALETTE = [
    "#E63946", "#F4A261", "#2A9D8F", "#457B9D", "#6A4C93", "#F7B731",
    "#26C485", "#EF476F", "#118AB2", "#06D6A0", "#FF6B6B", "#4ECDC4",
    "#FFFFFF", "#000000", "#1E293B", "#64748B", "#E2E8F0", "transparent"
];

function ColorPickerDropdown({
    icon,
    value,
    onChange,
    title,
    disabled
}: {
    icon: React.ReactNode,
    value?: string,
    onChange: (c: string) => void,
    title: string,
    disabled?: boolean
}) {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) {
                setOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    return (
        <div className="relative flex" ref={ref}>
            <button
                type="button"
                className="flex items-center gap-1 p-1 hover:bg-white/10 rounded disabled:opacity-50"
                title={title}
                onClick={() => setOpen(!open)}
                disabled={disabled}
            >
                {icon}
                <div
                    className="w-4 h-4 border border-white/20 rounded-sm"
                    style={{ backgroundColor: value || "transparent" }}
                />
            </button>
            {open && (
                <div className="absolute top-full left-0 mt-1 w-44 p-2 bg-gray-800 border border-gray-700 shadow-xl rounded-md grid grid-cols-6 gap-1 z-50">
                    {COLOR_PALETTE.map((color) => (
                        <button
                            key={color}
                            onClick={() => {
                                onChange(color);
                                setOpen(false);
                            }}
                            className={`w-5 h-5 rounded-full border border-white/10 hover:scale-110 transition-transform ${color === "transparent" ? "bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdib3g9IjAgMCAyIDIiPjxwYXRoIGQ9Ik0wLDBIMlYySDB2LTJaIiBmaWxsPSIjRkZGIi8+PHBhdGggZD0iTTAsMUgxVjJIMFoiIGZpbGw9IiNDQ0MiLz48cGF0aCBkPSJNMiwxSDFWMHExLDBsMSxWMXoiIGZpbGw9IiNDQ0MiLz48L3N2Zz4=')] text-xs text-black" : ""}`}
                            style={color !== "transparent" ? { backgroundColor: color } : {}}
                            title={color}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}

export function FormattingToolbar({
    onFormatChange
}: {
    onFormatChange: (cellId: string, formatted: any) => void
}) {
    const selectedCell = useSheetStore((s) => s.selectedCell);
    const cells = useSheetStore((s) => s.cells);

    const cellData = selectedCell ? cells[selectedCell] : null;
    const format = cellData?.formatted || {};

    // Keyboard shortcuts
    useEffect(() => {
        if (!selectedCell) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.metaKey || e.ctrlKey) {
                if (e.key === 'b') {
                    e.preventDefault();
                    onFormatChange(selectedCell, { ...format, bold: !format.bold });
                } else if (e.key === 'i') {
                    e.preventDefault();
                    onFormatChange(selectedCell, { ...format, italic: !format.italic });
                }
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [selectedCell, format, onFormatChange]);

    const disabled = !selectedCell;

    return (
        <div className="flex h-10 items-center justify-between border-b border-white/[0.07] bg-gray-900/50 px-3 shrink-0">
            <div className="flex items-center gap-2">
                {/* Bold */}
                <button
                    className={`h-7 w-7 rounded font-serif font-bold transition-colors disabled:opacity-50 ${format.bold ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30' : 'text-gray-300 hover:bg-white/10 hover:text-white'}`}
                    disabled={disabled}
                    onClick={() => onFormatChange(selectedCell!, { ...format, bold: !format.bold })}
                    title="Bold (Cmd/Ctrl+B)"
                >
                    B
                </button>

                {/* Italic */}
                <button
                    className={`h-7 w-7 rounded font-serif italic transition-colors disabled:opacity-50 ${format.italic ? 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30' : 'text-gray-300 hover:bg-white/10 hover:text-white'}`}
                    disabled={disabled}
                    onClick={() => onFormatChange(selectedCell!, { ...format, italic: !format.italic })}
                    title="Italic (Cmd/Ctrl+I)"
                >
                    I
                </button>

                <div className="h-4 w-px bg-white/10 mx-1" />

                {/* Text Color */}
                <ColorPickerDropdown
                    icon={
                        <svg className="w-4 h-4 text-gray-300" fill="currentColor" viewBox="0 0 24 24">
                            <path d="M12 3L4 20H6.5L8 16H16L17.5 20H20L12 3ZM9.14 13L12 5.5L14.86 13H9.14Z" />
                        </svg>
                    }
                    value={format.color}
                    onChange={(color) => onFormatChange(selectedCell!, { ...format, color: color === 'transparent' ? undefined : color })}
                    title="Text color"
                    disabled={disabled}
                />

                {/* Background Color */}
                <ColorPickerDropdown
                    icon={
                        <svg className="w-4 h-4 text-gray-300" fill="currentColor" viewBox="0 0 24 24">
                            <path d="M16 3H4V18H16V3ZM18 5L22 9V20C22 20.55 21.55 21 21 21H5V19H20V9L18 7V5ZM14 16H6V5H14V16ZM12 7H8V9H12V7ZM12 11H8V13H12V11Z" />
                        </svg>
                    }
                    value={format.bgColor}
                    onChange={(bgColor) => onFormatChange(selectedCell!, { ...format, bgColor: bgColor === 'transparent' ? undefined : bgColor })}
                    title="Fill color"
                    disabled={disabled}
                />
            </div>
            {/* FormattingToolbar right side if any */}
        </div>
    );
}
