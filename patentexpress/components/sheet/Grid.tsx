"use client";

import {
    useCallback,
    useLayoutEffect,
    useRef,
    useState,
    useMemo,
    useEffect
} from "react";
import Cell from "@/components/sheet/Cell";
import { useSheetStore, makeCellId, parseCell } from "@/stores/sheetStore";
import type { CellData } from "@/lib/firebase/types";
import { useKeyboardNavigation } from "@/hooks/useKeyboardNavigation";
import { CollaboratorCursor } from "./CollaboratorCursor";
import { usePresence } from "@/hooks/usePresence";
import { useParams } from "next/navigation";

// ─── Grid constants ───────────────────────────────────────────────────────────
const ROW_HDR_W = 50;     // px
const COL_HDR_H = 28;     // px
const COLS = 26;          // A–Z
const ROWS = 100;
const Math_min = Math.min;
const Math_max = Math.max;

const COL_LETTERS = Array.from({ length: COLS }, (_, i) => String.fromCharCode(65 + i));

interface GridProps {
    onCommit: (cellId: string, value: string) => void;
}

export default function Grid({ onCommit }: GridProps) {
    const cells = useSheetStore((s) => s.cells);
    const selectedCell = useSheetStore((s) => s.selectedCell);
    const editingCell = useSheetStore((s) => s.editingCell);
    const selectCell = useSheetStore((s) => s.selectCell);
    const startEditing = useSheetStore((s) => s.startEditing);
    const stopEditing = useSheetStore((s) => s.stopEditing);

    const params = useParams();
    const docId = typeof params.docId === "string" ? params.docId : "";
    const { activeUsers } = usePresence(docId, selectedCell);

    // ── Resizable Col/Row Arrays ──────────────────────────────────────────
    const [colWidths, setColWidths] = useState<number[]>(Array(COLS).fill(120));
    const [rowHeights, setRowHeights] = useState<number[]>(Array(ROWS).fill(28));

    const colOffsets = useMemo(() => {
        const off = [0];
        for (let i = 0; i < COLS; i++) off.push(off[i] + colWidths[i]);
        return off;
    }, [colWidths]);

    const rowOffsets = useMemo(() => {
        const off = [0];
        for (let i = 0; i < ROWS; i++) off.push(off[i] + rowHeights[i]);
        return off;
    }, [rowHeights]);

    const headerContentWidth = colOffsets[COLS];
    const headerContentHeight = rowOffsets[ROWS];

    // ── Refs ──────────────────────────────────────────────────────────────
    const scrollRef = useRef<HTMLDivElement>(null);
    const colHdrRef = useRef<HTMLDivElement>(null);
    const rowHdrRef = useRef<HTMLDivElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    useKeyboardNavigation(containerRef, onCommit);

    // ── Visible range state ───────────────────────────────────────────────
    const [range, setRange] = useState({ colStart: 0, colEnd: 10, rowStart: 0, rowEnd: 30 });

    const computeRange = useCallback(() => {
        const el = scrollRef.current;
        const wrapper = containerRef.current;
        if (!el || !wrapper) return;

        const { scrollLeft, scrollTop, clientWidth, clientHeight } = el;

        let colStart = 0;
        while (colOffsets[colStart + 1] < scrollLeft && colStart < COLS - 1) colStart++;
        let colEnd = colStart;
        while (colOffsets[colEnd] < scrollLeft + clientWidth && colEnd < COLS) colEnd++;

        let rowStart = 0;
        while (rowOffsets[rowStart + 1] < scrollTop && rowStart < ROWS - 1) rowStart++;
        let rowEnd = rowStart;
        while (rowOffsets[rowEnd] < scrollTop + clientHeight && rowEnd < ROWS) rowEnd++;

        setRange({
            colStart: Math_max(0, colStart - 2),
            colEnd: Math_min(COLS - 1, colEnd + 2),
            rowStart: Math_max(0, rowStart - 2),
            rowEnd: Math_min(ROWS - 1, rowEnd + 2),
        });
    }, [colOffsets, rowOffsets]);

    useLayoutEffect(() => {
        computeRange();
    }, [computeRange]);

    const handleScroll = useCallback(() => {
        const el = scrollRef.current;
        if (!el) return;
        if (colHdrRef.current) colHdrRef.current.scrollLeft = el.scrollLeft;
        if (rowHdrRef.current) rowHdrRef.current.scrollTop = el.scrollTop;
        computeRange();
    }, [computeRange]);

    // ── Scroll selected cell into view ────────────────────────────────────
    useEffect(() => {
        if (!selectedCell || !scrollRef.current) return;
        const { col, row } = parseCell(selectedCell);

        const el = scrollRef.current;
        const cellLeft = colOffsets[col];
        const cellTop = rowOffsets[row];
        const cellW = colWidths[col];
        const cellH = rowHeights[row];

        const { scrollLeft, scrollTop, clientWidth, clientHeight } = el;

        if (cellLeft < scrollLeft) el.scrollLeft = cellLeft;
        else if (cellLeft + cellW > scrollLeft + clientWidth) el.scrollLeft = cellLeft + cellW - clientWidth;

        if (cellTop < scrollTop) el.scrollTop = cellTop;
        else if (cellTop + cellH > scrollTop + clientHeight) el.scrollTop = cellTop + cellH - clientHeight;
    }, [selectedCell, colOffsets, rowOffsets, colWidths, rowHeights]);

    // ── Resizing Logic ────────────────────────────────────────────────────
    const [resizingCol, setResizingCol] = useState<{ index: number; startX: number; startW: number } | null>(null);
    const [resizingRow, setResizingRow] = useState<{ index: number; startY: number; startH: number } | null>(null);

    useEffect(() => {
        if (!resizingCol && !resizingRow) return;

        const onMouseMove = (e: MouseEvent) => {
            if (resizingCol) {
                const newW = Math_max(40, resizingCol.startW + (e.clientX - resizingCol.startX));
                setColWidths(prev => {
                    const c = [...prev];
                    c[resizingCol.index] = newW;
                    return c;
                });
            } else if (resizingRow) {
                const newH = Math_max(20, resizingRow.startH + (e.clientY - resizingRow.startY));
                setRowHeights(prev => {
                    const r = [...prev];
                    r[resizingRow.index] = newH;
                    return r;
                });
            }
        };

        const onMouseUp = () => {
            setResizingCol(null);
            setResizingRow(null);
        };

        window.addEventListener("mousemove", onMouseMove);
        window.addEventListener("mouseup", onMouseUp);
        return () => {
            window.removeEventListener("mousemove", onMouseMove);
            window.removeEventListener("mouseup", onMouseUp);
        };
    }, [resizingCol, resizingRow]);

    const handleCellCommit = useCallback((cellId: string, value: string) => {
        stopEditing();
        onCommit(cellId, value);
    }, [stopEditing, onCommit]);

    // ── Pre-compute Arrays ────────────────────────────────────────────────
    const visibleRows: number[] = [];
    for (let r = range.rowStart; r <= range.rowEnd; r++) visibleRows.push(r);
    const visibleCols: number[] = [];
    for (let c = range.colStart; c <= range.colEnd; c++) visibleCols.push(c);

    return (
        <div
            ref={containerRef}
            className={`flex flex-col overflow-hidden bg-gray-950 focus-within:outline-none ${resizingCol ? "cursor-col-resize" : ""} ${resizingRow ? "cursor-row-resize" : ""}`}
            style={{ flex: 1, minHeight: 0 }}
            tabIndex={0}
        >
            {/* Top-left corner + Column headers */}
            <div className="flex shrink-0 border-b border-white/[0.08]" style={{ height: COL_HDR_H }}>
                <div className="shrink-0 border-r border-white/[0.08] bg-gray-900" style={{ width: ROW_HDR_W }} />

                <div ref={colHdrRef} className="overflow-hidden" style={{ flex: 1 }}>
                    <div className="relative" style={{ width: headerContentWidth, height: COL_HDR_H }}>
                        {COL_LETTERS.map((letter, colIdx) => (
                            <div
                                key={letter}
                                className="absolute flex items-center justify-center border-r border-white/[0.08] bg-gray-900 font-mono text-[11px] font-semibold text-gray-500 select-none group"
                                style={{
                                    left: colOffsets[colIdx],
                                    width: colWidths[colIdx],
                                    height: COL_HDR_H,
                                }}
                            >
                                {letter}
                                {/* Drag Handle */}
                                <div
                                    className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-indigo-500/50"
                                    onMouseDown={(e) => {
                                        e.preventDefault();
                                        setResizingCol({ index: colIdx, startX: e.clientX, startW: colWidths[colIdx] });
                                    }}
                                />
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* Row headers + Cells */}
            <div className="flex" style={{ flex: 1, minHeight: 0 }}>
                {/* Row Headers */}
                <div ref={rowHdrRef} className="shrink-0 overflow-hidden border-r border-white/[0.08]" style={{ width: ROW_HDR_W }}>
                    <div className="relative" style={{ height: headerContentHeight }}>
                        {Array.from({ length: ROWS }, (_, rowIdx) => (
                            <div
                                key={rowIdx}
                                className="absolute flex items-center justify-end bg-gray-900 pr-2 font-mono text-[11px] text-gray-600 select-none border-b border-white/[0.08] group"
                                style={{
                                    top: rowOffsets[rowIdx],
                                    width: ROW_HDR_W,
                                    height: rowHeights[rowIdx],
                                }}
                            >
                                {rowIdx + 1}
                                {/* Drag Handle */}
                                <div
                                    className="absolute bottom-0 left-0 right-0 h-1.5 cursor-row-resize hover:bg-indigo-500/50 z-10"
                                    onMouseDown={(e) => {
                                        e.preventDefault();
                                        setResizingRow({ index: rowIdx, startY: e.clientY, startH: rowHeights[rowIdx] });
                                    }}
                                />
                            </div>
                        ))}
                    </div>
                </div>

                {/* Main scrollable cell area */}
                <div
                    ref={scrollRef}
                    className="overflow-auto relative"
                    style={{ flex: 1 }}
                    onScroll={handleScroll}
                    onClick={(e) => { if (e.target === e.currentTarget) selectCell(null); }}
                >
                    <div className="relative" style={{ width: headerContentWidth, height: headerContentHeight }}>

                        {/* Render active collaborators cursors underneath editable cells or over them */}
                        {activeUsers.map(user => {
                            if (!user.selectedCell) return null;
                            const coords = parseCell(user.selectedCell);
                            // Avoid parsing error rendering on deleted columns/rows
                            if (coords.col >= COLS || coords.row >= ROWS) return null;

                            return (
                                <CollaboratorCursor
                                    key={user.uid}
                                    name={user.displayName}
                                    color={user.color}
                                    x={colOffsets[coords.col]}
                                    y={rowOffsets[coords.row]}
                                    width={colWidths[coords.col]}
                                    height={rowHeights[coords.row]}
                                />
                            );
                        })}

                        {visibleRows.map((rowIdx) =>
                            visibleCols.map((colIdx) => {
                                const id = makeCellId(colIdx, rowIdx);
                                const cellData: CellData | undefined = cells[id];

                                return (
                                    <div
                                        key={id}
                                        className="absolute outline-none"
                                        style={{
                                            left: colOffsets[colIdx],
                                            top: rowOffsets[rowIdx],
                                            width: colWidths[colIdx],
                                            height: rowHeights[rowIdx],
                                        }}
                                    >
                                        <Cell
                                            cellId={id}
                                            data={cellData}
                                            isSelected={selectedCell === id}
                                            isEditing={editingCell === id}
                                            onCommit={handleCellCommit}
                                            onSelect={selectCell}
                                            onStartEditing={startEditing}
                                        />
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
