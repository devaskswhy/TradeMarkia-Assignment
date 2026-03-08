"use client";

import { usePresence } from "@/hooks/usePresence";
import { useSheetStore } from "@/stores/sheetStore";

export default function PresenceBar({ docId }: { docId: string }) {
    const selectedCell = useSheetStore((s) => s.selectedCell);
    const { activeUsers } = usePresence(docId, selectedCell);

    const maxShown = 5;
    const shownUsers = activeUsers.slice(0, maxShown);
    const overflowing = activeUsers.length - maxShown;

    if (activeUsers.length === 0) return null;

    return (
        <div className="flex -space-x-1.5 overflow-hidden p-1 mr-2">
            {shownUsers.map((user) => (
                <div
                    key={user.uid}
                    className="group relative flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold text-white ring-2 ring-gray-900 transition-transform hover:z-10 hover:scale-110"
                    style={{ backgroundColor: user.color }}
                >
                    {user.displayName.charAt(0).toUpperCase()}
                    <span className="pointer-events-none absolute -bottom-8 whitespace-nowrap rounded bg-gray-800 px-2 py-1 text-[10px] opacity-0 shadow-lg ring-1 ring-white/10 transition-opacity group-hover:opacity-100 z-50">
                        {user.displayName}
                    </span>
                </div>
            ))}
            {overflowing > 0 && (
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-gray-800 text-[10px] font-medium text-white ring-2 ring-gray-900 z-0">
                    +{overflowing}
                </div>
            )}
        </div>
    );
}
