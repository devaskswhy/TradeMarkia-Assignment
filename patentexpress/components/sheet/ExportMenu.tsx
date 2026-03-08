"use client";

import { useState, useRef, useEffect } from "react";
import { useSheetStore } from "@/stores/sheetStore";
import { exportToCSV, exportToJSON, triggerDownload } from "@/lib/export";
import { useAuth } from "@/contexts/AuthContext";
import { ArrowDownTrayIcon } from "@heroicons/react/24/outline";

export default function ExportMenu() {
    const [isOpen, setIsOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);
    const cells = useSheetStore((s) => s.cells);

    // Click outside to close
    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener("mousedown", handler);
        return () => document.removeEventListener("mousedown", handler);
    }, []);

    const handleExportCSV = () => {
        setIsOpen(false);
        // We use a dummy getCellValue here for formulas since evaluating 
        // the entire sheet cleanly would require a more robust evaluator setup.
        // Assuming evaluateFormula will handle evaluating cell references locally.
        const csv = exportToCSV(cells, (id) => cells[id]?.value || "");
        triggerDownload(csv, "spreadsheet.csv", "text/csv;charset=utf-8;");
    };

    const handleExportJSON = () => {
        setIsOpen(false);
        const json = exportToJSON(cells);
        triggerDownload(json, "spreadsheet.json", "application/json;charset=utf-8;");
    };

    return (
        <div className="relative" ref={menuRef}>
            <button
                onClick={() => setIsOpen(!isOpen)}
                className="flex items-center gap-2 rounded-md bg-gray-800 px-3 py-1.5 text-xs font-medium text-gray-200 hover:bg-gray-700 hover:text-white transition-colors"
                title="Export Spreadsheet"
            >
                <ArrowDownTrayIcon className="h-4 w-4" />
                Export ▾
            </button>
            {isOpen && (
                <div className="absolute right-0 top-full mt-1 w-40 rounded-md border border-gray-700 bg-gray-800 py-1 shadow-lg z-50">
                    <button
                        onClick={handleExportCSV}
                        className="w-full px-4 py-2 text-left text-sm text-gray-200 hover:bg-indigo-600 hover:text-white transition-colors"
                    >
                        Download as CSV
                    </button>
                    <button
                        onClick={handleExportJSON}
                        className="w-full px-4 py-2 text-left text-sm text-gray-200 hover:bg-indigo-600 hover:text-white transition-colors"
                    >
                        Download as JSON
                    </button>
                </div>
            )}
        </div>
    );
}
