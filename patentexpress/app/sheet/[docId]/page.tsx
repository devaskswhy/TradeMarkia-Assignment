"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import AuthGuard from "@/components/auth/AuthGuard";
import Grid from "@/components/sheet/Grid";
import FormulaBar from "@/components/sheet/FormulaBar";
import { useAuth } from "@/contexts/AuthContext";
import { getDocument, updateDocumentTitle } from "@/lib/documents";
import type { SpreadsheetDoc } from "@/lib/firebase/types";

// New components & hooks
import { useSheetSync } from "@/hooks/useSheetSync";
import { useToast } from "@/contexts/ToastContext";
import WriteStatusIndicator from "@/components/sheet/WriteStatusIndicator";
import PresenceBar from "@/components/sheet/PresenceBar";
import ExportMenu from "@/components/sheet/ExportMenu";
import { FormattingToolbar } from "@/components/sheet/FormattingToolbar";
import { ErrorBoundary } from "@/components/ErrorBoundary";

function SheetContent() {
    const params = useParams();
    const router = useRouter();
    const { user, userProfile } = useAuth();
    const { showToast } = useToast();
    const docId = typeof params.docId === "string" ? params.docId : "";

    // Load document metadata
    const [doc, setDoc] = useState<SpreadsheetDoc | null>(null);
    const [docLoading, setDocLoading] = useState(true);

    // Title editing
    const [titleDraft, setTitleDraft] = useState("");
    const [editingTitle, setEditingTitle] = useState(false);
    const titleInputRef = useRef<HTMLInputElement>(null);

    // Setup Sync & Actions
    const { publishCell, publishFormatting } = useSheetSync(docId);

    useEffect(() => {
        if (!docId) return;
        getDocument(docId)
            .then((d) => {
                if (!d) {
                    showToast("Document not found.", "error");
                    router.push("/dashboard");
                    return;
                }
                setDoc(d);
                setTitleDraft(d.title);
                document.title = `${d.title} - GridSync`;
            })
            .catch((err: unknown) => {
                // If permission-denied we show an error via toast
                if (err instanceof Error && err.message.includes("permission-denied")) {
                    showToast("You don't have access to this document.", "error");
                } else {
                    showToast("Failed to load document.", "error");
                }
                router.push("/dashboard");
            })
            .finally(() => setDocLoading(false));
    }, [docId, router, showToast]);

    // Update document title handler
    const commitTitleRename = async () => {
        setEditingTitle(false);
        const trimmed = titleDraft.trim() || "Untitled Spreadsheet";
        setTitleDraft(trimmed);
        if (doc && trimmed !== doc.title) {
            document.title = `${trimmed} - GridSync`;
            try {
                await updateDocumentTitle(docId, trimmed);
                setDoc((prev) => prev ? { ...prev, title: trimmed } : prev);
            } catch (err) {
                console.error("[Sheet] rename error:", err);
                setTitleDraft(doc.title);
                document.title = `${doc.title} - GridSync`;
            }
        }
    };

    const handleTitleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Enter") commitTitleRename();
        if (e.key === "Escape") {
            setTitleDraft(doc?.title ?? "");
            setEditingTitle(false);
        }
    };

    const startTitleEdit = () => {
        setEditingTitle(true);
        setTimeout(() => {
            titleInputRef.current?.select();
        }, 0);
    };

    if (docLoading) {
        return (
            <div className="flex h-screen items-center justify-center bg-gray-950">
                <div className="flex flex-col items-center gap-3">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-500 border-t-transparent" />
                    <p className="text-sm text-gray-500">Loading sheet…</p>
                </div>
            </div>
        );
    }

    // Wrap the core UI with ErrorBoundary here, meaning if the Grid renderer crashes
    // the document metadata / header remain functional.
    return (
        <div className="flex -mt-14 h-screen flex-col bg-gray-950 text-white overflow-hidden">
            {/* Top Bar (Document Header) */}
            <header className="flex h-14 shrink-0 items-center gap-3 border-b border-white/[0.07] bg-gray-900/95 px-3 backdrop-blur-md">
                <Link
                    href="/dashboard"
                    title="Back to dashboard"
                    className="flex h-8 w-8 items-center justify-center rounded-md text-gray-400 hover:bg-white/10 hover:text-white transition-colors"
                >
                    <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                    </svg>
                </Link>

                <div className="h-6 w-px bg-white/10 mx-1" />

                {/* Inline Editable Title */}
                {editingTitle ? (
                    <input
                        ref={titleInputRef}
                        value={titleDraft}
                        maxLength={80}
                        onChange={(e) => setTitleDraft(e.target.value)}
                        onBlur={commitTitleRename}
                        onKeyDown={handleTitleKeyDown}
                        className="min-w-[120px] max-w-xs rounded border border-indigo-500 bg-gray-800 px-2 py-1 font-mono text-sm text-white outline-none ring-1 ring-indigo-500"
                    />
                ) : (
                    <button
                        onDoubleClick={startTitleEdit}
                        title="Double-click to rename"
                        className="min-w-0 max-w-xs truncate rounded px-2 py-1 font-mono text-sm font-medium text-gray-200 hover:bg-white/5 hover:text-white transition-colors"
                    >
                        {doc?.title ?? "Untitled Spreadsheet"}
                    </button>
                )}

                <div className="flex-1 flex items-center gap-3 ml-2">
                    <WriteStatusIndicator />
                </div>

                <PresenceBar docId={docId} />

                <ExportMenu />

                <div className="h-6 w-px bg-white/10 mx-1" />

                {userProfile && (
                    <div
                        className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white shadow-sm ring-2 ring-gray-900 ml-1"
                        style={{ backgroundColor: userProfile.color }}
                        title={userProfile.displayName}
                    >
                        {userProfile.displayName[0].toUpperCase()}
                    </div>
                )}
            </header>

            <ErrorBoundary>
                {/* Formatting Toolbar */}
                <FormattingToolbar onFormatChange={publishFormatting} />

                {/* Formula Bar */}
                <FormulaBar onCommit={publishCell} />

                {/* Grid Canvas */}
                <Grid onCommit={publishCell} />
            </ErrorBoundary>
        </div>
    );
}

export default function SheetPage() {
    return (
        <AuthGuard>
            <SheetContent />
        </AuthGuard>
    );
}
