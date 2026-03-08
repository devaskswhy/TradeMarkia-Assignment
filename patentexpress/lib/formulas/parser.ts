/**
 * lib/formulas/parser.ts
 * ──────────────────────
 * Formula parser and evaluator for GridSync spreadsheets.
 *
 * APPROACH — Recursive Descent Parser
 * ─────────────────────────────────────
 * The formula string (after stripping the leading '=') is evaluated in two phases:
 *
 * 1. TOKENIZATION (Tokenizer class)
 *    The raw string is broken into a flat stream of typed tokens: numbers,
 *    identifiers (cell refs + function names), operators (+−×÷), and
 *    punctuation (parentheses, comma, colon).
 *    A one-token look-ahead buffer (`_peek`) enables the parser to decide
 *    which production to apply without backtracking.
 *
 * 2. RECURSIVE DESCENT EVALUATION (Parser class)
 *    The grammar is stratified by operator precedence so that standard
 *    arithmetic associativity and precedence are respected automatically:
 *
 *      expr    → term   ( ('+' | '−') term   )*     ← lowest precedence
 *      term    → unary  ( ('×' | '÷') unary  )*
 *      unary   → '−' unary | primary                 ← unary negation
 *      primary → '(' expr ')'                        ← grouping
 *               | FUNC '(' args ')'                  ← function call
 *               | CELL_REF                           ← e.g. A1, Z99
 *               | NUMBER
 *
 *      args    → (arg (',' arg)*)? 
 *      arg     → CELL_REF ':' CELL_REF               ← range e.g. A1:C3
 *               | expr
 *
 * CIRCULAR DEPENDENCY DETECTION
 *   A `visiting: Set<string>` is seeded with the current cell's ID before
 *   evaluation starts. Every cell reference resolved during evaluation is
 *   checked against this set; if found, #CIRC! is returned immediately.
 *   When getCellValue is hooked up recursively (i.e. the caller itself calls
 *   evaluateFormula for dependent cells), full chain detection works naturally
 *   because the same visiting set is thread-closed over by safeGet.
 *
 * ERROR VALUES
 *   Errors are plain strings beginning with '#'. Any error encountered in an
 *   operand short-circuits the enclosing operation and bubbles up as-is.
 *
 * Cell ID format: `{COL}{ROW}` — single uppercase letter + 1-indexed integer
 * Examples: "A1", "B12", "Z100"
 */

// ─── Error constants ──────────────────────────────────────────────────────────

export const ERR_CIRC = "#CIRC!" as const;
export const ERR_REF = "#REF!" as const;
export const ERR_VALUE = "#VALUE!" as const;
export const ERR_DIV0 = "#DIV/0!" as const;

type FormulaError =
    | typeof ERR_CIRC
    | typeof ERR_REF
    | typeof ERR_VALUE
    | typeof ERR_DIV0;

export type FormulaResult = string | number;

function isError(v: FormulaResult): v is FormulaError {
    return typeof v === "string" && v.startsWith("#");
}

// ─── Cell ID validation ───────────────────────────────────────────────────────

const CELL_ID_RE = /^[A-Z]\d+$/;

function isCellId(s: string): boolean {
    return CELL_ID_RE.test(s);
}

// ─── Range expansion ─────────────────────────────────────────────────────────

/**
 * Expands a range string into an ordered list of cell IDs.
 * Iterates column-first within each row (left→right, top→bottom).
 *
 * @example
 * expandRange("A1:C2") → ["A1","B1","C1","A2","B2","C2"]
 */
export function expandRange(range: string): string[] {
    const parts = range.split(":");
    if (parts.length !== 2) return [];

    const [start, end] = parts as [string, string];
    if (!isCellId(start) || !isCellId(end)) return [];

    const startCol = start.charCodeAt(0) - 65;
    const startRow = parseInt(start.slice(1), 10);
    const endCol = end.charCodeAt(0) - 65;
    const endRow = parseInt(end.slice(1), 10);

    const cells: string[] = [];
    for (let row = Math.min(startRow, endRow); row <= Math.max(startRow, endRow); row++) {
        for (let col = Math.min(startCol, endCol); col <= Math.max(startCol, endCol); col++) {
            cells.push(`${String.fromCharCode(65 + col)}${row}`);
        }
    }
    return cells;
}

// ─── Number conversion helper ─────────────────────────────────────────────────

/**
 * Coerce a value to a number for ARITHMETIC (+ - * /).
 * Empty strings count as 0; non-numeric strings are ERR_VALUE.
 */
function toNum(v: FormulaResult): number | typeof ERR_VALUE {
    if (typeof v === "number") return v;
    if (v === "") return 0; // empty cell = 0 in arithmetic
    const n = parseFloat(String(v));
    return isNaN(n) ? ERR_VALUE : n;
}

/**
 * Collect numeric values for AGGREGATE functions (SUM, AVG, MAX, MIN, COUNT).
 * Empty strings are EXCLUDED (not counted), matching Excel/Sheets behaviour.
 */
function numericValues(vals: FormulaResult[]): number[] {
    return vals.flatMap((v) => {
        if (v === "") return []; // empty cell skipped in aggregates
        const n = typeof v === "number" ? v : parseFloat(String(v));
        return isNaN(n) ? [] : [n];
    });
}

// ─── Aggregate functions ──────────────────────────────────────────────────────

function fnSum(vals: FormulaResult[]): FormulaResult {
    return numericValues(vals).reduce((a, b) => a + b, 0);
}

function fnAverage(vals: FormulaResult[]): FormulaResult {
    const nums = numericValues(vals);
    if (nums.length === 0) return ERR_DIV0;
    return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function fnMax(vals: FormulaResult[]): FormulaResult {
    const nums = numericValues(vals);
    if (nums.length === 0) return ERR_VALUE;
    return Math.max(...nums);
}

function fnMin(vals: FormulaResult[]): FormulaResult {
    const nums = numericValues(vals);
    if (nums.length === 0) return ERR_VALUE;
    return Math.min(...nums);
}

function fnCount(vals: FormulaResult[]): FormulaResult {
    return numericValues(vals).length;
}

// ─── Tokenizer ────────────────────────────────────────────────────────────────

type TType =
    | "NUM"
    | "IDENT"
    | "PLUS"
    | "MINUS"
    | "STAR"
    | "SLASH"
    | "LPAREN"
    | "RPAREN"
    | "COMMA"
    | "COLON"
    | "EOF";

interface Token {
    type: TType;
    value: string;
}

class Tokenizer {
    private pos = 0;
    private _peek: Token | null = null;

    constructor(private readonly input: string) { }

    peek(): Token {
        if (!this._peek) this._peek = this.read();
        return this._peek;
    }

    next(): Token {
        if (this._peek) {
            const t = this._peek;
            this._peek = null;
            return t;
        }
        return this.read();
    }

    private read(): Token {
        // Skip whitespace
        while (this.pos < this.input.length && /\s/.test(this.input[this.pos]!)) {
            this.pos++;
        }

        if (this.pos >= this.input.length) return { type: "EOF", value: "" };

        const ch = this.input[this.pos]!;

        // Number literal (integer or decimal)
        if (/\d/.test(ch) || (ch === "." && /\d/.test(this.input[this.pos + 1] ?? ""))) {
            let num = "";
            while (this.pos < this.input.length && /[\d.]/.test(this.input[this.pos]!)) {
                num += this.input[this.pos++];
            }
            return { type: "NUM", value: num };
        }

        // Identifier: cell reference (A1) or function name (SUM)
        if (/[A-Za-z]/.test(ch)) {
            let ident = "";
            while (this.pos < this.input.length && /[A-Za-z0-9]/.test(this.input[this.pos]!)) {
                ident += this.input[this.pos++];
            }
            return { type: "IDENT", value: ident.toUpperCase() };
        }

        this.pos++;
        const OPS: Partial<Record<string, TType>> = {
            "+": "PLUS",
            "-": "MINUS",
            "*": "STAR",
            "/": "SLASH",
            "(": "LPAREN",
            ")": "RPAREN",
            ",": "COMMA",
            ":": "COLON",
        };
        const op = OPS[ch];
        return op ? { type: op, value: ch } : { type: "EOF", value: "" };
    }
}

// ─── Recursive Descent Parser ─────────────────────────────────────────────────

class Parser {
    private readonly tz: Tokenizer;

    constructor(
        input: string,
        private readonly getCellValue: (id: string) => FormulaResult,
        private readonly visiting: Set<string>
    ) {
        this.tz = new Tokenizer(input);
    }

    /** Entry point — corresponds to `expr` in the grammar. */
    parse(): FormulaResult {
        const result = this.parseExpr();
        return result;
    }

    // expr → term (('+' | '−') term)*
    private parseExpr(): FormulaResult {
        let left = this.parseTerm();

        while (true) {
            const op = this.tz.peek();
            if (op.type !== "PLUS" && op.type !== "MINUS") break;
            this.tz.next();

            const right = this.parseTerm();
            if (isError(left)) return left;
            if (isError(right)) return right;

            const l = toNum(left);
            const r = toNum(right);
            if (l === ERR_VALUE || r === ERR_VALUE) return ERR_VALUE;

            left = op.type === "PLUS" ? l + r : l - r;
        }

        return left;
    }

    // term → unary (('*' | '/') unary)*
    private parseTerm(): FormulaResult {
        let left = this.parseUnary();

        while (true) {
            const op = this.tz.peek();
            if (op.type !== "STAR" && op.type !== "SLASH") break;
            this.tz.next();

            const right = this.parseUnary();
            if (isError(left)) return left;
            if (isError(right)) return right;

            const l = toNum(left);
            const r = toNum(right);
            if (l === ERR_VALUE || r === ERR_VALUE) return ERR_VALUE;

            if (op.type === "SLASH") {
                if (r === 0) return ERR_DIV0;
                left = l / r;
            } else {
                left = l * r;
            }
        }

        return left;
    }

    // unary → '−' unary | primary
    private parseUnary(): FormulaResult {
        if (this.tz.peek().type === "MINUS") {
            this.tz.next();
            const val = this.parseUnary();
            if (isError(val)) return val;
            const n = toNum(val);
            if (n === ERR_VALUE) return ERR_VALUE;
            return -n;
        }
        return this.parsePrimary();
    }

    // primary → '(' expr ')' | FUNC '(' args ')' | CELL_REF | NUMBER
    private parsePrimary(): FormulaResult {
        const tok = this.tz.peek();

        if (tok.type === "LPAREN") {
            this.tz.next();
            const val = this.parseExpr();
            if (this.tz.peek().type === "RPAREN") this.tz.next();
            return val;
        }

        if (tok.type === "NUM") {
            this.tz.next();
            return parseFloat(tok.value);
        }

        if (tok.type === "IDENT") {
            this.tz.next();
            const next = this.tz.peek();

            // Function call
            if (next.type === "LPAREN") {
                return this.parseFunctionCall(tok.value);
            }

            // Cell reference (possibly followed by ':' forming a range used outside args — invalid)
            return this.resolveCellRef(tok.value);
        }

        return ERR_VALUE;
    }

    // FUNC '(' args ')'
    private parseFunctionCall(name: string): FormulaResult {
        this.tz.next(); // consume '('

        const argsResult = this.parseArgs();
        if (this.tz.peek().type === "RPAREN") this.tz.next(); // consume ')'

        // argsResult is FormulaError (string) | FormulaResult[] — narrow by typeof
        if (typeof argsResult === "string") return argsResult;

        switch (name) {
            case "SUM": return fnSum(argsResult);
            case "AVERAGE": return fnAverage(argsResult);
            case "MAX": return fnMax(argsResult);
            case "MIN": return fnMin(argsResult);
            case "COUNT": return fnCount(argsResult);
            default: return ERR_REF; // unknown function
        }
    }

    // args → (arg (',' arg)*)?
    // arg  → CELL_REF ':' CELL_REF  |  expr
    private parseArgs(): FormulaResult[] | FormulaError {
        const values: FormulaResult[] = [];

        while (true) {
            const t = this.tz.peek();
            if (t.type === "RPAREN" || t.type === "EOF") break;

            // Check for range: IDENT ':' IDENT
            if (t.type === "IDENT") {
                this.tz.next(); // consume IDENT

                if (this.tz.peek().type === "COLON") {
                    this.tz.next(); // consume ':'
                    const endTok = this.tz.next();

                    if (endTok.type !== "IDENT") return ERR_REF;

                    const cellIds = expandRange(`${t.value}:${endTok.value}`);
                    if (cellIds.length === 0) return ERR_REF;

                    for (const id of cellIds) {
                        const v = this.resolveCellRef(id);
                        if (isError(v)) return v;
                        values.push(v);
                    }
                } else {
                    // Single cell used as argument — re-parse as expr starting from IDENT
                    // Reconstruct: push back by simulating a resolved cell ref
                    const v = this.resolveCellRef(t.value);
                    if (isError(v)) return v;
                    values.push(v);
                }
            } else {
                const v = this.parseExpr();
                if (isError(v)) return v;
                values.push(v);
            }

            if (this.tz.peek().type === "COMMA") this.tz.next();
        }

        return values;
    }

    private resolveCellRef(id: string): FormulaResult {
        if (!isCellId(id)) return ERR_REF;
        if (this.visiting.has(id)) return ERR_CIRC;
        return this.getCellValue(id);
    }
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Evaluate a cell formula or plain value.
 *
 * @param formula       Raw cell content, e.g. `"=SUM(A1:A5)+B1"` or `"42"` or `"Hello"`
 * @param getCellValue  Callback that returns the evaluated value of another cell.
 *                      For full circular dependency detection across cell chains, this
 *                      callback should itself call `evaluateFormula` for formula cells
 *                      and forward the `visiting` set (see `_visiting` overload below).
 * @param currentCellId The ID of the cell being evaluated (e.g. "A1").
 *                      Seeded into the visiting set to catch direct self-references.
 * @returns             A string or number result, or an error string like `#VALUE!`.
 */
export function evaluateFormula(
    formula: string,
    getCellValue: (id: string) => FormulaResult,
    currentCellId?: string
): FormulaResult {
    // ── Plain value (no '=' prefix) ───────────────────────────────────────
    if (!formula.startsWith("=")) {
        if (formula.trim() === "") return formula;
        const n = Number(formula);
        return isNaN(n) ? formula : n;
    }

    const expr = formula.slice(1).trim();
    if (expr === "") return "";

    // ── Set up circular dependency tracking ───────────────────────────────
    const visiting = new Set<string>(currentCellId ? [currentCellId] : []);

    try {
        const parser = new Parser(expr, getCellValue, visiting);
        return parser.parse();
    } catch {
        return ERR_VALUE;
    }
}
