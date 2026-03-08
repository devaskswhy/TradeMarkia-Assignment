"use client";

import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useState,
} from "react";
import {
    GoogleAuthProvider,
    onAuthStateChanged,
    signInWithPopup,
    signOut as firebaseSignOut,
    User,
} from "firebase/auth";
import { doc, getDoc, getDocFromServer, setDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "@/lib/firebase/client";
import type { UserProfile } from "@/lib/firebase/types";

// ─── Color palette (12 visually distinct) ────────────────────────────────────

const COLOR_PALETTE: readonly string[] = [
    "#E63946", // red
    "#F4A261", // orange
    "#2A9D8F", // teal
    "#457B9D", // steel blue
    "#6A4C93", // purple
    "#F7B731", // yellow
    "#26C485", // emerald
    "#EF476F", // pink
    "#118AB2", // cerulean
    "#06D6A0", // mint
    "#FF6B6B", // coral
    "#4ECDC4", // turquoise
] as const;

function randomColor(): string {
    return COLOR_PALETTE[Math.floor(Math.random() * COLOR_PALETTE.length)];
}

// ─── Context shape ────────────────────────────────────────────────────────────

interface AuthContextValue {
    user: User | null;
    userProfile: UserProfile | null;
    loading: boolean;
    /** True when the user has just signed in for the first time and needs to pick a display name */
    needsDisplayName: boolean;
    signInWithGoogle: () => Promise<void>;
    signOut: () => Promise<void>;
    setDisplayName: (name: string) => Promise<void>;
    authError: string | null;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// ─── Provider ─────────────────────────────────────────────────────────────────

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
    const [loading, setLoading] = useState(true);
    const [needsDisplayName, setNeedsDisplayName] = useState(false);
    // Temp store for uid+email while we wait for the user to pick a name
    const [pendingUid, setPendingUid] = useState<string | null>(null);
    const [pendingEmail, setPendingEmail] = useState<string | null>(null);
    const [pendingPhoto, setPendingPhoto] = useState<string | null>(null);
    const [authError, setAuthError] = useState<string | null>(null);

    // ── On mount: subscribe to Firebase auth state ──
    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
            // Clear any previous errors on state change
            if (authError) setAuthError(null);

            setUser(firebaseUser);

            if (!firebaseUser) {
                setUserProfile(null);
                setLoading(false);
                return;
            }

            try {
                const profileRef = doc(db, "users", firebaseUser.uid);

                // Firestore sometimes throws "offline" instantly on localhost due to fast refresh reconnects.
                // We add a single retry with a 1.5s delay and use getDocFromServer to force bypassing local cache states.
                let profileSnap;
                try {
                    profileSnap = await getDocFromServer(profileRef);
                } catch (initialErr: any) {
                    if (initialErr?.code === "unavailable" || initialErr?.message?.includes("offline")) {
                        console.warn("[AuthContext] Firestore offline, retrying in 1.5s...");
                        await new Promise(r => setTimeout(r, 1500));
                        try {
                            profileSnap = await getDocFromServer(profileRef);
                        } catch (secondErr: any) {
                            if (secondErr?.code === "unavailable" || secondErr?.message?.includes("offline")) {
                                throw new Error(
                                    "🚨 Firestore Connection Failed (Offline). " +
                                    "1) Check if your internet is working and turn off AdBlockers. " +
                                    "2) CRITICAL: Did you click 'Create Database' under 'Firestore Database' in the Firebase Console? " +
                                    "If you don't have a Firestore Database provisioned, it will block connections."
                                );
                            }
                            throw secondErr;
                        }
                    } else {
                        throw initialErr;
                    }
                }

                if (profileSnap.exists()) {
                    setUserProfile(profileSnap.data() as UserProfile);
                    setNeedsDisplayName(false);
                } else {
                    // New user — we need a display name before creating the profile
                    setPendingUid(firebaseUser.uid);
                    setPendingEmail(firebaseUser.email ?? "");
                    setPendingPhoto(firebaseUser.photoURL ?? null);
                    setNeedsDisplayName(true);
                }
            } catch (err: any) {
                console.error("[AuthContext] Error fetching user profile:", err);
                if (err?.code === "permission-denied") {
                    setAuthError(
                        "🔒 Firestore blocked access: Your database rules are set to deny reads/writes. " +
                        "Go to the Firebase Console → Firestore → Rules, and allow read/write."
                    );
                } else {
                    setAuthError(err?.message || "Failed to load user profile.");
                }
            } finally {
                setLoading(false);
            }
        });

        return () => unsubscribe();
    }, []);

    // ── Sign in with Google (Popup) ──
    const signInWithGoogle = useCallback(async () => {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: "select_account" });
        try {
            await signInWithPopup(auth, provider);
        } catch (err: any) {
            // Ignore errors caused by the user closing the popup or clicking multiple times
            if (err?.code === "auth/popup-closed-by-user" || err?.code === "auth/cancelled-popup-request") {
                return;
            }
            console.error("[AuthContext] Google sign-in error:", err);
            if (err?.code === "auth/popup-blocked") {
                setAuthError("Popup blocked by browser. Please allow popups for localhost to sign in.");
            }
        }
    }, []);

    // ── Sign out ──
    const signOut = useCallback(async () => {
        await firebaseSignOut(auth);
        setUser(null);
        setUserProfile(null);
        setNeedsDisplayName(false);
        setPendingUid(null);
        setPendingEmail(null);
        setPendingPhoto(null);
    }, []);

    // ── Set display name (called after first Google sign-in) ──
    const setDisplayName = useCallback(
        async (name: string) => {
            const uid = pendingUid ?? user?.uid;
            const email = pendingEmail ?? user?.email ?? "";
            const photo = pendingPhoto ?? user?.photoURL ?? undefined;

            if (!uid) throw new Error("No authenticated user");

            const profile: UserProfile = {
                uid,
                displayName: name.trim(),
                color: randomColor(),
                email,
                ...(photo ? { photoURL: photo } : {}),
            };

            const profileRef = doc(db, "users", uid);
            await setDoc(profileRef, {
                ...profile,
                createdAt: serverTimestamp(),
            });

            setUserProfile(profile);
            setNeedsDisplayName(false);
            setPendingUid(null);
            setPendingEmail(null);
            setPendingPhoto(null);
        },
        [pendingUid, pendingEmail, pendingPhoto, user]
    );

    return (
        <AuthContext.Provider
            value={{
                user,
                userProfile,
                loading,
                needsDisplayName,
                signInWithGoogle,
                signOut,
                setDisplayName,
                authError,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useAuth(): AuthContextValue {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error("useAuth must be used within <AuthProvider>");
    return ctx;
}
