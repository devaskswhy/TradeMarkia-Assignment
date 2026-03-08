"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";

export default function TopNav() {
    const { user, userProfile, loading, signOut } = useAuth();
    const pathname = usePathname();

    // Hide the nav on the login page
    if (pathname === "/login") return null;

    return (
        <header className="fixed inset-x-0 top-0 z-50 border-b border-white/[0.06] bg-gray-950/80 backdrop-blur-md">
            <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
                {/* ── Brand ── */}
                <Link
                    href="/"
                    className="flex items-center gap-2 font-bold text-white tracking-tight hover:opacity-80 transition"
                >
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-xs font-black shadow shadow-indigo-500/40">
                        GS
                    </span>
                    GridSync
                </Link>

                {/* ── Right side ── */}
                <div className="flex items-center gap-3">
                    {loading ? (
                        /* Skeleton while auth resolves */
                        <div className="h-8 w-28 animate-pulse rounded-full bg-white/10" />
                    ) : user && userProfile ? (
                        <>
                            {/* User info */}
                            <div className="flex items-center gap-2.5">
                                {/* Avatar */}
                                {userProfile.photoURL ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                        src={userProfile.photoURL}
                                        alt={userProfile.displayName}
                                        className="h-8 w-8 rounded-full object-cover outline outline-2 outline-offset-1"
                                        style={{ outlineColor: userProfile.color }}
                                    />
                                ) : (
                                    <div
                                        className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white"
                                        style={{ backgroundColor: userProfile.color }}
                                    >
                                        {userProfile.displayName[0].toUpperCase()}
                                    </div>
                                )}
                                {/* Name */}
                                <span className="hidden text-sm font-medium text-gray-200 sm:block">
                                    {userProfile.displayName}
                                </span>
                            </div>

                            {/* Sign out */}
                            <button
                                id="btn-sign-out"
                                onClick={signOut}
                                className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-gray-300 transition hover:bg-white/10 hover:text-white"
                            >
                                Sign out
                            </button>
                        </>
                    ) : (
                        <Link
                            href="/login"
                            className="rounded-lg bg-indigo-600 px-4 py-1.5 text-sm font-semibold text-white shadow shadow-indigo-500/30 transition hover:bg-indigo-500"
                        >
                            Sign in
                        </Link>
                    )}
                </div>
            </div>
        </header>
    );
}
