import type { Config } from "jest";

const config: Config = {
    preset: "ts-jest",
    testEnvironment: "node",
    moduleNameMapper: {
        // Resolve Next.js path alias @/* → ./*
        "^@/(.*)$": "<rootDir>/$1",
    },
    testMatch: ["**/*.test.ts", "**/*.test.tsx"],
    transform: {
        "^.+\\.tsx?$": [
            "ts-jest",
            {
                tsconfig: {
                    // Relax for tests — avoid Next.js-specific compiler options
                    jsx: "react",
                    esModuleInterop: true,
                },
            },
        ],
    },
};

export default config;
