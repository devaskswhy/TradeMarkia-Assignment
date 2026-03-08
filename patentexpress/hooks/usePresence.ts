"use client";

import { useEffect, useState, useRef } from "react";
import { type Unsubscribe } from "firebase/database";
import { registerPresence, updateSelectedCell, removePresence, subscribeToPresence } from "@/lib/cells";
import { useAuth } from "@/contexts/AuthContext";
import type { ActiveUser } from "@/lib/firebase/types";

export function usePresence(docId: string, selectedCell: string | null) {
    const { userProfile } = useAuth();
    const [activeUsers, setActiveUsers] = useState<ActiveUser[]>([]);
    const intervalRef = useRef<NodeJS.Timeout>(null);

    // Initial Registration & Heartbeat
    useEffect(() => {
        if (!userProfile) return;

        let isRegistered = false;

        const setup = async () => {
            await registerPresence(docId, {
                uid: userProfile.uid,
                displayName: userProfile.displayName,
                color: userProfile.color,
                selectedCell: selectedCell || undefined,
            });
            isRegistered = true;
        };

        setup().catch(console.error);

        // Heartbeat every 30s to update lastSeen in Firebase
        // By just calling updateSelectedCell with the current cell, it touches the timestamp.
        intervalRef.current = setInterval(() => {
            if (!isRegistered) return;
            updateSelectedCell(docId, userProfile.uid, selectedCell).catch(console.error);
        }, 30000);

        return () => {
            if (intervalRef.current) clearInterval(intervalRef.current);
            // We rely on RTDB onDisconnect() to clean up the presence node
            // gracefully on unmount or tab close. But we explicitly remove on unmount.
            removePresence(docId, userProfile.uid).catch(console.error);
        };
    }, [docId, userProfile]);

    // Update selected cell whenever it changes (debounced by 200ms)
    useEffect(() => {
        if (!userProfile) return;
        const timeoutId = setTimeout(() => {
            updateSelectedCell(docId, userProfile.uid, selectedCell).catch(console.error);
        }, 200);
        return () => clearTimeout(timeoutId);
    }, [docId, userProfile, selectedCell]);

    // Subscribe to all other users' presence
    useEffect(() => {
        if (!userProfile) return;
        const unsubscribe: Unsubscribe = subscribeToPresence(docId, (usersData) => {
            // Filter out self + stale users (> 2 mins old)
            const now = Date.now();
            const users = usersData
                .filter((u) => u.uid !== userProfile.uid)
                .filter((u) => {
                    const staleThreshold = 2 * 60 * 1000;
                    return !u.lastSeen || (now - u.lastSeen < staleThreshold);
                });
            setActiveUsers(users);
        });

        return () => unsubscribe();
    }, [docId, userProfile]);

    return { activeUsers };
}
