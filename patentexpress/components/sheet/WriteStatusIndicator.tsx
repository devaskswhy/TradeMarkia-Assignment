"use client";

import { useSheetStore } from "@/stores/sheetStore";
import { CheckIcon, ArrowPathIcon, ExclamationTriangleIcon } from "@heroicons/react/24/outline";

export default function WriteStatusIndicator() {
    const status = useSheetStore((s) => s.writeStatus.status);

    if (status === "idle") return null;

    return (
        <div
            className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition-all duration-300 ${status === "saving" ? "bg-indigo-500/10 text-indigo-400" :
                    status === "saved" ? "bg-emerald-500/10 text-emerald-400 opacity-0 animate-fade-out" :
                        "bg-red-500/10 text-red-400"
                }`}
            style={{
                animationFillMode: "forwards",
                animationDelay: status === "saved" ? "1.5s" : "0s",
                animationDuration: "1.5s"
            }}
        >
            {status === "saving" && (
                <>
                    <ArrowPathIcon className="h-3 w-3 animate-spin" />
                    Saving…
                </>
            )}
            {status === "saved" && (
                <>
                    <CheckIcon className="h-3 w-3" />
                    Saved
                </>
            )}
            {status === "error" && (
                <>
                    <ExclamationTriangleIcon className="h-3 w-3" />
                    Failed
                </>
            )}
        </div>
    );
}
