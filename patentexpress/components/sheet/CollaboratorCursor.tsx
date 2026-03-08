"use client";

import { memo } from "react";

interface CollaboratorCursorProps {
    x: number;
    y: number;
    width: number;
    height: number;
    color: string;
    name: string;
}

export const CollaboratorCursor = memo(function CollaboratorCursor({
    x, y, width, height, color, name
}: CollaboratorCursorProps) {
    return (
        <div
            className="pointer-events-none absolute z-20"
            style={{
                left: x,
                top: y,
                width,
                height,
                border: `2px solid ${color}`,
                boxShadow: `0 0 0 1px rgba(0,0,0,0.1)`,
            }}
        >
            <div
                className="absolute -top-[18px] -right-[2px] rounded-t-sm rounded-bl-sm px-1.5 py-0.5 text-[10px] font-bold text-white whitespace-nowrap shadow-sm"
                style={{ backgroundColor: color }}
            >
                {name}
            </div>
        </div>
    );
});
