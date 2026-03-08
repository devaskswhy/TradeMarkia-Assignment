import type { CellData } from "./firebase/types";
import { evaluateFormula } from "./formulas/parser";
import { parseCell } from "@/stores/sheetStore";

/**
 * Escapes a CSV value. Quotes strings if they contain commas, newlines, or quotes.
 */
function escapeCSV(val: string): string {
    if (val.includes(",") || val.includes("\n") || val.includes("\"")) {
        return `"${val.replace(/"/g, '""')}"`;
    }
    return val;
}

/**
 * Exports the current sheet state to a CSV string.
 * It computes the bounding box of the active data (max row/col).
 */
export function exportToCSV(
    cells: Record<string, CellData>,
    getCellValue: (cellId: string) => string | number
): string {
    let maxColIndex = 0;
    let maxRowIndex = 0;

    // 1. Find bounding box
    for (const [cellId, data] of Object.entries(cells)) {
        if (!data || (!data.value && !data.formula)) continue;

        const match = cellId.match(/^([A-Z]+)(\d+)$/);
        if (!match) continue;

        const { col: colIndex, row: rowIndex } = parseCell(`${match[1]}${match[2]}`);

        if (colIndex > maxColIndex) maxColIndex = colIndex;
        if (rowIndex > maxRowIndex) maxRowIndex = rowIndex;
    }

    if (maxColIndex === 0 && maxRowIndex === 0 && Object.keys(cells).length === 0) {
        return ""; // Empty sheet
    }

    // 2. Generate CSV matrix
    const rows: string[][] = [];
    for (let r = 0; r <= maxRowIndex; r++) {
        const row: string[] = [];
        for (let c = 0; c <= maxColIndex; c++) {
            // Convert indices back to IDs (A, B, C...)
            // `c` is 0-indexed (A=0, B=1, ... Z=25)
            // wait, colIdToIndex returns A=1, B=2, Z=26
            // we should convert 0..maxCol to A..
            let colName = "";
            let temp = c + 1;
            while (temp > 0) {
                const remainder = (temp - 1) % 26;
                colName = String.fromCharCode(65 + remainder) + colName;
                temp = Math.floor((temp - remainder) / 26);
            }

            const cellId = `${colName}${r + 1}`;
            const cell = cells[cellId];

            if (!cell) {
                row.push("");
            } else if (cell.formula) {
                const computed = evaluateFormula(cell.formula, getCellValue, cellId);
                row.push(escapeCSV(String(computed)));
            } else {
                row.push(escapeCSV(cell.value || ""));
            }
        }
        rows.push(row);
    }

    return rows.map((row) => row.join(",")).join("\n");
}

/**
 * Trigger a browser download of a string content.
 */
export function triggerDownload(content: string, filename: string, mimeType: string) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    URL.revokeObjectURL(url);
}

/**
 * Export raw cell JSON structure
 */
export function exportToJSON(cells: Record<string, CellData>): string {
    return JSON.stringify(cells, null, 2);
}
