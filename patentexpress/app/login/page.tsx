"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";

export default function LoginPage() {
    const { user, userProfile, loading, needsDisplayName, signInWithGoogle, setDisplayName, authError } =
        useAuth();
    const router = useRouter();

    const [displayName, setDisplayNameInput] = useState("");
    const [nameError, setNameError] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [signingIn, setSigningIn] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);

    // ── Redirect once fully set up ──────────────────────────────────────────
    useEffect(() => {
        if (!loading && user && userProfile && !needsDisplayName && !authError) {
            router.replace("/");
        }
    }, [loading, user, userProfile, needsDisplayName, authError, router]);

    // ── Auto-focus name input when it appears ──────────────────────────────
    useEffect(() => {
        if (needsDisplayName) inputRef.current?.focus();
    }, [needsDisplayName]);

    // ── Handlers ───────────────────────────────────────────────────────────
    const handleGoogleSignIn = () => {
        // We do NOT set any React state here (like setSigningIn(true)) before calling Google.
        // Doing so forces React to re-render, which breaks the browser's "synchronous user click" 
        // context and causes strict browsers to instantly throw auth/popup-blocked.
        signInWithGoogle().catch(() => { });
    };

    const handleNameSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const trimmed = displayName.trim();
        if (!trimmed) {
            setNameError("Please enter a display name.");
            return;
        }
        if (trimmed.length < 2) {
            setNameError("Name must be at least 2 characters.");
            return;
        }
        if (trimmed.length > 32) {
            setNameError("Name must be 32 characters or fewer.");
            return;
        }
        setNameError("");
        setSubmitting(true);
        try {
            await setDisplayName(trimmed);
            router.replace("/");
        } catch (err) {
            console.error(err);
            setNameError("Something went wrong. Please try again.");
        } finally {
            setSubmitting(false);
        }
    };

    // ── Loading state ───────────────────────────────────────────────────────
    if (loading) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-gray-950">
                <div className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-500 border-t-transparent" />
            </div>
        );
    }

    return (
        <main className="flex min-h-screen items-center justify-center bg-gray-950 px-4">
            {/* Subtle radial glow */}
            <div
                aria-hidden
                className="pointer-events-none absolute inset-0 flex items-center justify-center"
            >
                <div className="h-[500px] w-[500px] rounded-full bg-indigo-900/20 blur-3xl" />
            </div>

            <div className="relative w-full max-w-md">
                {/* Card */}
                <div className="rounded-2xl border border-white/10 bg-gray-900/80 p-10 shadow-2xl backdrop-blur-sm">
                    {/* Logo + title */}
                    <div className="mb-8 flex flex-col items-center gap-2 text-center">
                        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 shadow-lg shadow-indigo-500/30">
                            <svg
                                className="h-7 w-7 text-white"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth={2}
                                viewBox="0 0 24 24"
                            >
                                <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    d="M3 10h18M3 6h18M3 14h18M3 18h18"
                                />
                            </svg>
                        </div>
                        <h1 className="text-2xl font-bold tracking-tight text-white">GridSync</h1>
                        <p className="text-sm text-gray-400">
                            {needsDisplayName
                                ? "Almost there — pick a display name"
                                : "Collaborative spreadsheets, in real time"}
                        </p>
                    </div>

                    {authError && (
                        <div className="mb-6 rounded-lg bg-red-500/10 p-4 border border-red-500/20 text-sm text-red-400 text-center">
                            {authError}
                        </div>
                    )}

                    {/* ── Step 1: Google Sign-in ── */}
                    {!needsDisplayName && (
                        <div className="flex flex-col gap-4">
                            <button
                                id="btn-google-signin"
                                onClick={handleGoogleSignIn}
                                className="flex w-full items-center justify-center gap-3 rounded-xl border border-white/10 bg-white/5 px-5 py-3 text-sm font-medium text-white transition hover:bg-white/10 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                {/* Google "G" logo */}
                                <svg className="h-5 w-5" viewBox="0 0 24 24">
                                    <path
                                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                                        fill="#4285F4"
                                    />
                                    <path
                                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                                        fill="#34A853"
                                    />
                                    <path
                                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                                        fill="#FBBC05"
                                    />
                                    <path
                                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                                        fill="#EA4335"
                                    />
                                </svg>
                                Continue with Google
                            </button>

                            <p className="text-center text-xs text-gray-500">
                                By signing in you agree to our{" "}
                                <a href="#" className="underline underline-offset-2 hover:text-gray-300">
                                    Terms
                                </a>{" "}
                                and{" "}
                                <a href="#" className="underline underline-offset-2 hover:text-gray-300">
                                    Privacy Policy
                                </a>
                                .
                            </p>
                        </div>
                    )}

                    {/* ── Step 2: Display name form (new users only) ── */}
                    {needsDisplayName && (
                        <form onSubmit={handleNameSubmit} className="flex flex-col gap-5" noValidate>
                            <div className="flex flex-col gap-1.5">
                                <label
                                    htmlFor="display-name"
                                    className="text-sm font-medium text-gray-300"
                                >
                                    Display name
                                </label>
                                <input
                                    id="display-name"
                                    ref={inputRef}
                                    type="text"
                                    value={displayName}
                                    onChange={(e) => {
                                        setDisplayNameInput(e.target.value);
                                        if (nameError) setNameError("");
                                    }}
                                    placeholder="e.g. Alex Kim"
                                    maxLength={32}
                                    className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder-gray-500 outline-none ring-indigo-500 transition focus:border-indigo-500 focus:ring-2"
                                />
                                {nameError && (
                                    <p className="text-xs text-red-400" role="alert">
                                        {nameError}
                                    </p>
                                )}
                                <p className="text-xs text-gray-500">
                                    This is how collaborators will see you. You can change it later.
                                </p>
                            </div>

                            <button
                                id="btn-save-display-name"
                                type="submit"
                                disabled={submitting}
                                className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-500/20 transition hover:bg-indigo-500 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                {submitting ? (
                                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                                ) : null}
                                {submitting ? "Saving…" : "Get started →"}
                            </button>
                        </form>
                    )}
                </div>

                {/* Footer */}
                <p className="mt-6 text-center text-xs text-gray-600">
                    GridSync · Powered by Firebase
                </p>
            </div>
        </main>
    );
}
