"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AuthGuard from "@/components/auth/AuthGuard";
import { useAuth } from "@/contexts/AuthContext";
import {
    createDocument,
    deleteDocument,
    subscribeToUserDocuments,
    updateDocumentTitle,
} from "@/lib/documents";
import { deleteCells } from "@/lib/cells";
import type { SpreadsheetDoc } from "@/lib/firebase/types";

// ─── Relative time helper ─────────────────────────────────────────────────────

function relativeTime(date: Date): string {
    const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
    if (seconds < 5) return "just now";
    if (seconds < 60) return `${seconds}s ago`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 30) return `${days}d ago`;
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

// ─── Delete confirmation dialog ───────────────────────────────────────────────

interface ConfirmDialogProps {
    title: string;
    onConfirm: () => void;
    onCancel: () => void;
}

function ConfirmDialog({ title, onConfirm, onCancel }: ConfirmDialogProps) {
    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
            onClick={onCancel}
        >
            <div
                className="w-full max-w-sm rounded-2xl border border-white/10 bg-gray-900 p-6 shadow-2xl"
                onClick={(e) => e.stopPropagation()}
            >
                <h2 className="mb-1 text-base font-semibold text-white">Delete spreadsheet?</h2>
                <p className="mb-5 text-sm text-gray-400">
                    <span className="font-mono text-gray-200">"{title}"</span> will be permanently
                    deleted. This cannot be undone.
                </p>
                <div className="flex justify-end gap-3">
                    <button
                        onClick={onCancel}
                        className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm text-gray-300 transition hover:bg-white/10"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={onConfirm}
                        className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow transition hover:bg-red-500 active:scale-95"
                    >
                        Delete
                    </button>
                </div>
            </div>
        </div>
    );
}

// ─── Document card ────────────────────────────────────────────────────────────

interface DocCardProps {
    doc: SpreadsheetDoc;
    currentUid: string;
    onOpen: (id: string) => void;
    onRename: (id: string, newTitle: string) => void;
    onDelete: (doc: SpreadsheetDoc) => void;
}

function DocCard({ doc, currentUid, onOpen, onRename, onDelete }: DocCardProps) {
    const [editing, setEditing] = useState(false);
    const [titleDraft, setTitleDraft] = useState(doc.title);
    const inputRef = useRef<HTMLInputElement>(null);

    const isOwner = doc.ownerId === currentUid;

    const startEdit = (e: React.MouseEvent) => {
        e.stopPropagation();
        setTitleDraft(doc.title);
        setEditing(true);
        setTimeout(() => inputRef.current?.select(), 0);
    };

    const commitRename = () => {
        const trimmed = titleDraft.trim();
        setEditing(false);
        if (trimmed && trimmed !== doc.title) {
            onRename(doc.id, trimmed);
        } else {
            setTitleDraft(doc.title);
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Enter") commitRename();
        if (e.key === "Escape") {
            setTitleDraft(doc.title);
            setEditing(false);
        }
    };

    return (
        <div
            className="group relative flex cursor-pointer flex-col justify-between rounded-xl border border-white/[0.07] bg-gray-900/60 p-5 transition duration-200 hover:border-indigo-500/40 hover:bg-gray-900 hover:shadow-lg hover:shadow-indigo-900/20"
            onClick={() => !editing && onOpen(doc.id)}
        >
            {/* Grid lines watermark */}
            <div
                aria-hidden
                className="pointer-events-none absolute inset-0 rounded-xl opacity-[0.04]"
                style={{
                    backgroundImage:
                        "repeating-linear-gradient(0deg, #fff 0px, #fff 1px, transparent 1px, transparent 20px), repeating-linear-gradient(90deg, #fff 0px, #fff 1px, transparent 1px, transparent 20px)",
                }}
            />

            {/* Top row: icon + actions */}
            <div className="relative mb-4 flex items-start justify-between">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-900/50 text-indigo-400">
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M3 6h18M3 14h18M3 18h18" />
                    </svg>
                </div>

                {/* Action buttons — appear on hover */}
                <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                        title="Rename"
                        onClick={startEdit}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-gray-500 transition hover:bg-white/10 hover:text-gray-200"
                    >
                        <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536M9 13l6.586-6.586a2 2 0 012.828 0l.172.172a2 2 0 010 2.828L12 16H9v-3z" />
                        </svg>
                    </button>
                    <button
                        title="Delete"
                        onClick={(e) => { e.stopPropagation(); onDelete(doc); }}
                        className="flex h-7 w-7 items-center justify-center rounded-md text-gray-500 transition hover:bg-red-500/20 hover:text-red-400"
                    >
                        <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6M1 7h22M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2" />
                        </svg>
                    </button>
                </div>
            </div>

            {/* Title */}
            <div className="relative mb-3 min-h-[2rem]" onClick={(e) => e.stopPropagation()}>
                {editing ? (
                    <input
                        ref={inputRef}
                        autoFocus
                        value={titleDraft}
                        onChange={(e) => setTitleDraft(e.target.value)}
                        onBlur={commitRename}
                        onKeyDown={handleKeyDown}
                        maxLength={80}
                        className="w-full rounded-md border border-indigo-500 bg-gray-800 px-2 py-0.5 font-mono text-sm text-white outline-none ring-1 ring-indigo-500"
                    />
                ) : (
                    <p
                        onDoubleClick={startEdit}
                        title="Double-click to rename"
                        className="cursor-text truncate font-mono text-sm font-medium text-gray-100"
                    >
                        {doc.title}
                    </p>
                )}
            </div>

            {/* Footer meta */}
            <div className="flex items-center justify-between">
                <span className="text-xs text-gray-500">{relativeTime(doc.updatedAt)}</span>
                {!isOwner && (
                    <span className="rounded-full bg-indigo-900/40 px-2 py-0.5 text-[10px] font-medium text-indigo-400">
                        Shared
                    </span>
                )}
            </div>
        </div>
    );
}

// ─── Empty state ──────────────────────────────────────────────────────────────

function EmptyState({ onCreate }: { onCreate: () => void }) {
    return (
        <div className="flex flex-col items-center justify-center gap-5 py-24 text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl border border-white/10 bg-gray-900">
                <svg className="h-9 w-9 text-gray-600" fill="none" stroke="currentColor" strokeWidth={1.5} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2" />
                </svg>
            </div>
            <div>
                <p className="text-base font-semibold text-gray-300">No spreadsheets yet</p>
                <p className="mt-1 text-sm text-gray-500">
                    Create your first spreadsheet to get started.
                </p>
            </div>
            <button
                onClick={onCreate}
                className="flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/20 transition hover:bg-indigo-500 active:scale-95"
            >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
                New Spreadsheet
            </button>
        </div>
    );
}

// ─── Main dashboard ───────────────────────────────────────────────────────────

function DashboardContent() {
    const { user, userProfile } = useAuth();
    const router = useRouter();

    const [docs, setDocs] = useState<SpreadsheetDoc[]>([]);
    const [loading, setLoading] = useState(true);
    const [creating, setCreating] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Pending delete state
    const [deleteTarget, setDeleteTarget] = useState<SpreadsheetDoc | null>(null);

    // Optimistic delete: keep a snapshot to revert to on failure
    const docsSnapshotRef = useRef<SpreadsheetDoc[]>([]);

    // ── Real-time Firestore listener ──
    useEffect(() => {
        if (!user?.uid) return;

        const unsub = subscribeToUserDocuments(
            user.uid,
            (freshDocs) => {
                setDocs(freshDocs);
                docsSnapshotRef.current = freshDocs;
                setLoading(false);
            },
            (err) => {
                setError(err.message);
                setLoading(false);
            }
        );

        return () => unsub();
    }, [user?.uid]);

    // ── Create ──
    const handleCreate = useCallback(async () => {
        if (!user?.uid || creating) return;
        setCreating(true);
        try {
            const newDoc = await createDocument(user.uid, "Untitled Spreadsheet");
            router.push(`/sheet/${newDoc.id}`);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to create document.");
            setCreating(false);
        }
    }, [user?.uid, creating, router]);

    // ── Rename (inline) ──
    const handleRename = useCallback(async (docId: string, newTitle: string) => {
        // Optimistic: update local state immediately
        setDocs((prev) =>
            prev.map((d) => (d.id === docId ? { ...d, title: newTitle } : d))
        );
        try {
            await updateDocumentTitle(docId, newTitle);
        } catch (err) {
            // Revert on failure
            setDocs(docsSnapshotRef.current);
            setError(err instanceof Error ? err.message : "Failed to rename.");
        }
    }, []);

    // ── Delete — optimistic ──
    const handleDeleteConfirm = useCallback(async () => {
        if (!deleteTarget) return;
        const target = deleteTarget;
        setDeleteTarget(null);

        // Snapshot current list then optimistically remove
        docsSnapshotRef.current = docs;
        setDocs((prev) => prev.filter((d) => d.id !== target.id));

        try {
            await deleteDocument(target.id);
            await deleteCells(target.id);
        } catch (err) {
            // Revert
            setDocs(docsSnapshotRef.current);
            setError(err instanceof Error ? err.message : "Failed to delete document.");
        }
    }, [deleteTarget, docs]);

    return (
        <>
            {/* Subtle dot-grid background */}
            <div
                aria-hidden
                className="pointer-events-none fixed inset-0 z-0"
                style={{
                    backgroundImage: "radial-gradient(circle, rgba(255,255,255,0.04) 1px, transparent 1px)",
                    backgroundSize: "28px 28px",
                }}
            />

            <div className="relative z-10 mx-auto max-w-6xl px-4 pb-20 pt-20 sm:px-6">
                {/* Header */}
                <div className="mb-8 flex items-center justify-between">
                    <div>
                        <h1 className="text-2xl font-bold text-white">My Spreadsheets</h1>
                        {userProfile && (
                            <p className="mt-0.5 text-sm text-gray-500">
                                Signed in as{" "}
                                <span className="font-medium text-gray-400">{userProfile.displayName}</span>
                            </p>
                        )}
                    </div>

                    <button
                        id="btn-new-spreadsheet"
                        onClick={handleCreate}
                        disabled={creating}
                        className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/20 transition hover:bg-indigo-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        {creating ? (
                            <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                        ) : (
                            <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                            </svg>
                        )}
                        {creating ? "Creating…" : "New Spreadsheet"}
                    </button>
                </div>

                {/* Error banner */}
                {error && (
                    <div className="mb-6 flex items-center justify-between rounded-xl border border-red-500/20 bg-red-950/30 px-4 py-3 text-sm text-red-400">
                        <span>{error}</span>
                        <button onClick={() => setError(null)} className="ml-4 text-red-500 hover:text-red-300">✕</button>
                    </div>
                )}

                {/* Loading skeleton */}
                {loading && (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {Array.from({ length: 6 }).map((_, i) => (
                            <div
                                key={i}
                                className="h-36 animate-pulse rounded-xl border border-white/[0.05] bg-gray-900/40"
                            />
                        ))}
                    </div>
                )}

                {/* Empty state */}
                {!loading && docs.length === 0 && (
                    <EmptyState onCreate={handleCreate} />
                )}

                {/* Document grid */}
                {!loading && docs.length > 0 && (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                        {docs.map((d) => (
                            <DocCard
                                key={d.id}
                                doc={d}
                                currentUid={user?.uid ?? ""}
                                onOpen={(id) => router.push(`/sheet/${id}`)}
                                onRename={handleRename}
                                onDelete={setDeleteTarget}
                            />
                        ))}
                    </div>
                )}
            </div>

            {/* Delete confirmation dialog */}
            {deleteTarget && (
                <ConfirmDialog
                    title={deleteTarget.title}
                    onConfirm={handleDeleteConfirm}
                    onCancel={() => setDeleteTarget(null)}
                />
            )}
        </>
    );
}

// ─── Page export (wrapped in AuthGuard) ──────────────────────────────────────

export default function DashboardPage() {
    return (
        <AuthGuard>
            <DashboardContent />
        </AuthGuard>
    );
}
