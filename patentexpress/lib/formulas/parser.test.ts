/**
 * lib/formulas/parser.test.ts
 * ────────────────────────────
 * Unit tests for the GridSync formula evaluator.
 * Run with: npx jest lib/formulas/parser.test.ts
 */

import {
    evaluateFormula,
    expandRange,
    ERR_CIRC,
    ERR_DIV0,
    ERR_REF,
    ERR_VALUE,
    type FormulaResult,
} from "./parser";

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Build a simple getCellValue mock from a static cell map. */
function mockCells(map: Record<string, FormulaResult>) {
    return (id: string): FormulaResult => map[id] ?? "";
}

// ─── expandRange ──────────────────────────────────────────────────────────────

describe("expandRange", () => {
    test("single cell range A1:A1 → [A1]", () => {
        expect(expandRange("A1:A1")).toEqual(["A1"]);
    });

    test("single row A1:C1 → [A1, B1, C1]", () => {
        expect(expandRange("A1:C1")).toEqual(["A1", "B1", "C1"]);
    });

    test("single col A1:A3 → [A1, A2, A3]", () => {
        expect(expandRange("A1:A3")).toEqual(["A1", "A2", "A3"]);
    });

    test("rectangular A1:C2 iterates col-first within each row", () => {
        expect(expandRange("A1:C2")).toEqual([
            "A1", "B1", "C1",
            "A2", "B2", "C2",
        ]);
    });

    test("reversed range B3:A1 still works (min/max normalised)", () => {
        const result = expandRange("B3:A1");
        expect(result).toContain("A1");
        expect(result).toContain("B3");
        expect(result.length).toBe(6);
    });

    test("invalid range returns []", () => {
        expect(expandRange("A1")).toEqual([]);
        expect(expandRange("FOO:BAR")).toEqual([]);
    });
});

// ─── Plain values (no '=' prefix) ────────────────────────────────────────────

describe("plain values", () => {
    const get = mockCells({});

    test("numeric string → number", () => {
        expect(evaluateFormula("42", get)).toBe(42);
    });

    test("decimal string → number", () => {
        expect(evaluateFormula("3.14", get)).toBeCloseTo(3.14);
    });

    test("non-numeric string → returned as-is", () => {
        expect(evaluateFormula("Hello", get)).toBe("Hello");
    });

    test("empty string → returned as-is", () => {
        expect(evaluateFormula("", get)).toBe("");
    });
});

// ─── Basic arithmetic ─────────────────────────────────────────────────────────

describe("arithmetic formulas", () => {
    const get = mockCells({});

    test("=2+3 → 5", () => {
        expect(evaluateFormula("=2+3", get)).toBe(5);
    });

    test("=10-4 → 6", () => {
        expect(evaluateFormula("=10-4", get)).toBe(6);
    });

    test("=3*4 → 12", () => {
        expect(evaluateFormula("=3*4", get)).toBe(12);
    });

    test("=10/4 → 2.5", () => {
        expect(evaluateFormula("=10/4", get)).toBe(2.5);
    });

    test("operator precedence: =2+3*4 → 14 (not 20)", () => {
        expect(evaluateFormula("=2+3*4", get)).toBe(14);
    });

    test("parentheses override precedence: =(2+3)*4 → 20", () => {
        expect(evaluateFormula("=(2+3)*4", get)).toBe(20);
    });

    test("unary negation: =-5+10 → 5", () => {
        expect(evaluateFormula("=-5+10", get)).toBe(5);
    });

    test("division by zero → #DIV/0!", () => {
        expect(evaluateFormula("=10/0", get)).toBe(ERR_DIV0);
    });
});

// ─── Cell references ──────────────────────────────────────────────────────────

describe("cell references", () => {
    const get = mockCells({ A1: 10, B2: 5, C3: "hello" });

    test("=A1 → 10", () => {
        expect(evaluateFormula("=A1", get)).toBe(10);
    });

    test("=A1+B2 → 15", () => {
        expect(evaluateFormula("=A1+B2", get)).toBe(15);
    });

    test("=A1*2-B2/5 → 19 (10*2 − 5/5)", () => {
        expect(evaluateFormula("=A1*2-B2/5", get)).toBe(19);
    });

    test("=C3 returns the string 'hello'", () => {
        expect(evaluateFormula("=C3", get)).toBe("hello");
    });

    test("referencing empty cell returns 0 for arithmetic", () => {
        // Empty string coerces to 0
        expect(evaluateFormula("=Z99+1", get)).toBe(1);
    });

    test("invalid ref =A999999 is valid syntax but resolves to empty", () => {
        // Row 999999 is not a cell in our grid but the parser still resolves it
        // via getCellValue; it'll return "" → treated as 0 in arithmetic
        expect(evaluateFormula("=A999999+0", get)).toBe(0);
    });
});

// ─── SUM ─────────────────────────────────────────────────────────────────────

describe("SUM", () => {
    const get = mockCells({ A1: 1, A2: 2, A3: 3, B1: 10, B3: 5 });

    test("=SUM(A1:A3) → 6", () => {
        expect(evaluateFormula("=SUM(A1:A3)", get)).toBe(6);
    });

    test("=SUM(A1:B1) → 11 (A1=1, B1=10)", () => {
        expect(evaluateFormula("=SUM(A1:B1)", get)).toBe(11);
    });

    test("=SUM(A1:A3)+B1 → 16 (nested: 6+10)", () => {
        expect(evaluateFormula("=SUM(A1:A3)+B1", get)).toBe(16);
    });

    test("empty cells count as 0 in SUM", () => {
        const g = mockCells({ A1: 5, A2: "" });
        expect(evaluateFormula("=SUM(A1:A2)", g)).toBe(5);
    });
});

// ─── AVERAGE ─────────────────────────────────────────────────────────────────

describe("AVERAGE", () => {
    test("=AVERAGE(A1:A3) where values are 1,2,3 → 2", () => {
        const get = mockCells({ A1: 1, A2: 2, A3: 3 });
        expect(evaluateFormula("=AVERAGE(A1:A3)", get)).toBe(2);
    });

    test("all empty range → #DIV/0!", () => {
        const get = mockCells({});
        expect(evaluateFormula("=AVERAGE(A1:A3)", get)).toBe(ERR_DIV0);
    });
});

// ─── MAX / MIN ────────────────────────────────────────────────────────────────

describe("MAX and MIN", () => {
    const get = mockCells({ A1: 3, B1: 7, C1: 2 });

    test("=MAX(A1:C1) → 7", () => {
        expect(evaluateFormula("=MAX(A1:C1)", get)).toBe(7);
    });

    test("=MIN(A1:C1) → 2", () => {
        expect(evaluateFormula("=MIN(A1:C1)", get)).toBe(2);
    });

    test("MAX of empty range → #VALUE!", () => {
        expect(evaluateFormula("=MAX(A1:A1)", mockCells({}))).toBe(ERR_VALUE);
    });
});

// ─── COUNT ───────────────────────────────────────────────────────────────────

describe("COUNT", () => {
    test("counts only numeric cells in range", () => {
        const get = mockCells({ A1: 1, A2: "text", A3: 3 });
        expect(evaluateFormula("=COUNT(A1:A3)", get)).toBe(2);
    });

    test("all empty → 0", () => {
        expect(evaluateFormula("=COUNT(A1:A5)", mockCells({}))).toBe(0);
    });
});

// ─── Error propagation ────────────────────────────────────────────────────────

describe("error propagation", () => {
    test("#VALUE! propagates through addition", () => {
        // &text + number → #VALUE!
        const get = mockCells({ A1: "text" });
        // =A1+1: "text" cannot be coerced to a number
        expect(evaluateFormula("=A1+1", get)).toBe(ERR_VALUE);
    });

    test("#DIV/0! propagates out of nested expression", () => {
        const get = mockCells({ A1: 0 });
        expect(evaluateFormula("=(10/A1)+5", get)).toBe(ERR_DIV0);
    });
});

// ─── Circular dependency detection ───────────────────────────────────────────

describe("circular dependency detection", () => {
    test("direct self-reference → #CIRC!", () => {
        // getCellValue is never called for self-refs; detected via visiting set
        const get = mockCells({ A1: 99 });
        expect(evaluateFormula("=A1", get, "A1")).toBe(ERR_CIRC);
    });

    test("non-self reference is fine", () => {
        const get = mockCells({ B1: 42 });
        expect(evaluateFormula("=B1", get, "A1")).toBe(42);
    });

    test("chain circular: A1→B1→A1 detected via safeGet wrapper", () => {
        // Simulate the caller evaluating formulas recursively
        const formulas: Record<string, string> = {
            A1: "=B1",
            B1: "=A1",
        };

        function evalCell(id: string, visiting: Set<string>): FormulaResult {
            if (visiting.has(id)) return ERR_CIRC;
            const formula = formulas[id];
            if (!formula) return 0;
            visiting.add(id);
            const result = evaluateFormula(
                formula,
                (refId) => evalCell(refId, new Set(visiting)),
                id
            );
            visiting.delete(id);
            return result;
        }

        expect(evalCell("A1", new Set())).toBe(ERR_CIRC);
    });
});

// ─── Complex / nested formulas ────────────────────────────────────────────────

describe("complex and nested formulas", () => {
    const get = mockCells({
        A1: 10, A2: 20, A3: 30,
        B1: 2, B2: 4, B3: 6,
    });

    test("=SUM(A1:A3)*B1 → 120 (60 * 2)", () => {
        expect(evaluateFormula("=SUM(A1:A3)*B1", get)).toBe(120);
    });

    test("=SUM(A1:A3)/COUNT(A1:A3) equals AVERAGE", () => {
        const sum = evaluateFormula("=SUM(A1:A3)", get) as number;
        const count = evaluateFormula("=COUNT(A1:A3)", get) as number;
        const avg = evaluateFormula("=AVERAGE(A1:A3)", get) as number;
        expect(sum / count).toBeCloseTo(avg);
    });

    test("=MAX(A1:A3)-MIN(B1:B3) → 28 (30−2)", () => {
        expect(evaluateFormula("=MAX(A1:A3)-MIN(B1:B3)", get)).toBe(28);
    });

    test("=(A1+A2)*B2-SUM(B1:B3) → (30)*4 - 12 = 108", () => {
        expect(evaluateFormula("=(A1+A2)*B2-SUM(B1:B3)", get)).toBe(108);
    });

    test("deeply nested: =(SUM(A1:A3)+MAX(B1:B3))/2 → (60+6)/2 = 33", () => {
        expect(evaluateFormula("=(SUM(A1:A3)+MAX(B1:B3))/2", get)).toBe(33);
    });
});

// ─── Edge cases ───────────────────────────────────────────────────────────────

describe("edge cases", () => {
    test("formula with trailing whitespace evaluates correctly", () => {
        expect(evaluateFormula("=2 + 3 ", mockCells({}))).toBe(5);
    });

    test("bare '=' returns empty string", () => {
        expect(evaluateFormula("=", mockCells({}))).toBe("");
    });

    test("negative cell value: =A1 where A1=-5 → -5", () => {
        expect(evaluateFormula("=A1", mockCells({ A1: -5 }))).toBe(-5);
    });

    test("=SUM over single cell A1:A1", () => {
        expect(evaluateFormula("=SUM(A1:A1)", mockCells({ A1: 99 }))).toBe(99);
    });

    test("unknown function → #REF!", () => {
        expect(evaluateFormula("=FOO(A1:A3)", mockCells({}))).toBe(ERR_REF);
    });
});
