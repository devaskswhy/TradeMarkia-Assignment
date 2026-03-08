"use client";

import React, { Component, ErrorInfo, ReactNode } from "react";

interface Props {
    children?: ReactNode;
}

interface State {
    hasError: boolean;
    error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
    public state: State = {
        hasError: false,
        error: null,
    };

    public static getDerivedStateFromError(error: Error): State {
        // Update state so the next render will show the fallback UI.
        return { hasError: true, error };
    }

    public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
        console.error("Uncaught error in ErrorBoundary:", error, errorInfo);
        // TODO: log error to Sentry or another reporting service here.
    }

    private handleReload = () => {
        window.location.reload();
    };

    public render() {
        if (this.state.hasError) {
            return (
                <div className="flex h-screen w-full flex-col items-center justify-center bg-gray-950 p-6 text-center text-white">
                    <div className="mb-6 rounded-full bg-red-500/10 p-4 shadow-xl">
                        <svg className="h-10 w-10 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                        </svg>
                    </div>
                    <h1 className="mb-2 text-2xl font-semibold">Something went wrong</h1>
                    <p className="mb-6 max-w-sm text-gray-400">
                        We encountered an unexpected error while loading the spreadsheet.
                    </p>
                    <div className="mb-8 rounded-lg border border-red-500/20 bg-gray-900 px-4 py-3 text-left font-mono text-sm text-red-400/80 max-w-lg w-full overflow-auto">
                        {this.state.error?.message || "Unknown error"}
                    </div>
                    <button
                        onClick={this.handleReload}
                        className="rounded-xl bg-indigo-600 px-6 py-3 font-semibold text-white shadow-lg transition-all hover:bg-indigo-500 active:scale-95"
                    >
                        Reload application
                    </button>
                </div>
            );
        }

        return this.props.children;
    }
}
