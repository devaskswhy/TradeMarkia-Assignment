"use client";

import React, { createContext, useContext, useState, useCallback, ReactNode } from "react";
import { XMarkIcon, CheckCircleIcon, ExclamationCircleIcon, InformationCircleIcon } from "@heroicons/react/24/outline";

export type ToastType = "success" | "error" | "info";

interface Toast {
    id: string;
    message: string;
    type: ToastType;
}

interface ToastContextValue {
    showToast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
    const [toasts, setToasts] = useState<Toast[]>([]);

    const showToast = useCallback((message: string, type: ToastType = "info") => {
        const id = Math.random().toString(36).substring(2, 9);
        setToasts((prev) => [...prev, { id, message, type }]);

        setTimeout(() => {
            setToasts((prev) => prev.filter((t) => t.id !== id));
        }, 4000);
    }, []);

    const removeToast = useCallback((id: string) => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
    }, []);

    return (
        <ToastContext.Provider value={{ showToast }}>
            {children}
            {/* Toast Container */}
            <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2">
                {toasts.map((toast) => (
                    <div
                        key={toast.id}
                        className="flex items-center gap-3 rounded-lg bg-gray-900 border border-white/10 p-4 shadow-xl backdrop-blur-md animate-slide-up-fade text-sm text-white min-w-[300px]"
                    >
                        {toast.type === "success" && <CheckCircleIcon className="h-5 w-5 text-emerald-400" />}
                        {toast.type === "error" && <ExclamationCircleIcon className="h-5 w-5 text-red-400" />}
                        {toast.type === "info" && <InformationCircleIcon className="h-5 w-5 text-blue-400" />}

                        <span className="flex-1">{toast.message}</span>

                        <button
                            onClick={() => removeToast(toast.id)}
                            className="rounded-full p-1 hover:bg-white/10 transition-colors"
                        >
                            <XMarkIcon className="h-4 w-4 text-gray-400" />
                        </button>
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    );
}

export function useToast() {
    const context = useContext(ToastContext);
    if (!context) {
        throw new Error("useToast must be used within a ToastProvider");
    }
    return context;
}
