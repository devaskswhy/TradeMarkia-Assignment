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
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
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

    // ── On mount: subscribe to Firebase auth state ──
    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
            setUser(firebaseUser);

            if (!firebaseUser) {
                setUserProfile(null);
                setLoading(false);
                return;
            }

            try {
                const profileRef = doc(db, "users", firebaseUser.uid);
                const profileSnap = await getDoc(profileRef);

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
            } catch (err) {
                console.error("[AuthContext] Error fetching user profile:", err);
            } finally {
                setLoading(false);
            }
        });

        return () => unsubscribe();
    }, []);

    // ── Sign in with Google ──
    const signInWithGoogle = useCallback(async () => {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: "select_account" });
        setLoading(true);
        try {
            await signInWithPopup(auth, provider);
            // onAuthStateChanged will handle the rest
        } catch (err) {
            console.error("[AuthContext] Google sign-in error:", err);
            setLoading(false);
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
