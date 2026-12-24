/**
 * Safe expression evaluator. Expressions are plain JSON trees of allowlisted
 * operators. There is no eval, no Function constructor and no property access:
 * an expression can only read named board variables and combine them.
 */
export type Value = number | string | boolean | string[];
export type Env = Record<string, Value>;

export type Expr = number | string | boolean | { var: string } | { op: OpName; args: Expr[] };

/**
 * Reads what a learner typed into a number box. Accepts an optional sign (a typed "+", "-" or a
 * Unicode minus/dash), digits and one decimal point or comma: "3", "+3", "−3", ".75", "0,5".
 * Anything else (blank, two signs, spaces inside, exponents, "Infinity", "NaN") is not a number.
 */
export function parseNumberEntry(raw: unknown): number | "" {
  const text = String(raw ?? "").trim().replace(/^[\u2212\u2010-\u2015\uFE63\uFF0D]/, "-").replace(",", ".");
  const m = /^([+-]?)(\d+(?:\.\d+)?|\.\d+)$/.exec(text);
  if (!m) return "";
  const value = Number(`${m[1] === "-" ? "-" : ""}${m[2] ?? ""}`);
  return Number.isFinite(value) ? value : "";
}

const toNum = (v: Value | undefined): number => {
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (Array.isArray(v)) return v.length;
  if (typeof v === "string") {
    const t = v.trim().replace(",", ".");
    return t === "" ? NaN : Number(t);
  }
  return NaN;
};
const toBool = (v: Value | undefined): boolean => {
  if (typeof v === "boolean") return v;
  if (typeof v === "number") return Number.isFinite(v) && v !== 0;
  if (Array.isArray(v)) return v.length > 0;
  return typeof v === "string" && v.trim() !== "";
};
const toStr = (v: Value | undefined): string => {
  if (typeof v === "number") return Number.isFinite(v) ? String(Math.round(v * 1e6) / 1e6) : "?";
  if (Array.isArray(v)) return v.join(", ");
  return v === undefined ? "" : String(v);
};
const EPS = 1e-9;
const same = (a: Value | undefined, b: Value | undefined): boolean => {
  if (typeof a === "number" || typeof b === "number") {
    const x = toNum(a);
    const y = toNum(b);
    return Number.isFinite(x) && Number.isFinite(y) && Math.abs(x - y) < EPS;
  }
  if (typeof a === "boolean" || typeof b === "boolean") return toBool(a) === toBool(b);
  return toStr(a).trim().toLowerCase() === toStr(b).trim().toLowerCase();
};
const clampNum = (n: number) => (Number.isFinite(n) ? Math.max(-1e12, Math.min(1e12, n)) : NaN);

interface OpDef {
  min: number;
  max: number;
  fn: (a: Value[]) => Value;
}
const n = (a: Value[], i: number) => toNum(a[i]);

export const OPS = {
  add: { min: 2, max: 8, fn: (a) => clampNum(a.reduce<number>((s, v) => s + toNum(v), 0)) },
  sub: { min: 2, max: 2, fn: (a) => clampNum(n(a, 0) - n(a, 1)) },
  mul: { min: 2, max: 8, fn: (a) => clampNum(a.reduce<number>((s, v) => s * toNum(v), 1)) },
  div: { min: 2, max: 2, fn: (a) => (n(a, 1) === 0 ? NaN : clampNum(n(a, 0) / n(a, 1))) },
  mod: { min: 2, max: 2, fn: (a) => (n(a, 1) === 0 ? NaN : n(a, 0) % n(a, 1)) },
  neg: { min: 1, max: 1, fn: (a) => -n(a, 0) },
  abs: { min: 1, max: 1, fn: (a) => Math.abs(n(a, 0)) },
  min: { min: 2, max: 8, fn: (a) => Math.min(...a.map(toNum)) },
  max: { min: 2, max: 8, fn: (a) => Math.max(...a.map(toNum)) },
  round: { min: 1, max: 1, fn: (a) => Math.round(n(a, 0)) },
  floor: { min: 1, max: 1, fn: (a) => Math.floor(n(a, 0)) },
  ceil: { min: 1, max: 1, fn: (a) => Math.ceil(n(a, 0)) },
  pow: {
    min: 2,
    max: 2,
    fn: (a) => clampNum(Math.pow(n(a, 0), Math.max(-12, Math.min(12, n(a, 1))))),
  },
  eq: { min: 2, max: 2, fn: (a) => same(a[0], a[1]) },
  neq: { min: 2, max: 2, fn: (a) => !same(a[0], a[1]) },
  lt: { min: 2, max: 2, fn: (a) => n(a, 0) < n(a, 1) },
  lte: { min: 2, max: 2, fn: (a) => n(a, 0) <= n(a, 1) + EPS },
  gt: { min: 2, max: 2, fn: (a) => n(a, 0) > n(a, 1) },
  gte: { min: 2, max: 2, fn: (a) => n(a, 0) >= n(a, 1) - EPS },
  approx: { min: 3, max: 3, fn: (a) => Math.abs(n(a, 0) - n(a, 1)) <= Math.abs(n(a, 2)) },
  between: { min: 3, max: 3, fn: (a) => n(a, 0) >= n(a, 1) - EPS && n(a, 0) <= n(a, 2) + EPS },
  and: { min: 1, max: 8, fn: (a) => a.every(toBool) },
  or: { min: 1, max: 8, fn: (a) => a.some(toBool) },
  not: { min: 1, max: 1, fn: (a) => !toBool(a[0]) },
  if: { min: 3, max: 3, fn: (a) => (toBool(a[0]) ? (a[1] ?? "") : (a[2] ?? "")) },
  count: {
    min: 1,
    max: 1,
    fn: (a) => (Array.isArray(a[0]) ? a[0].length : toStr(a[0]).length),
  },
  includes: {
    min: 2,
    max: 2,
    fn: (a) => (Array.isArray(a[0]) ? a[0].includes(toStr(a[1])) : toStr(a[0]).includes(toStr(a[1]))),
  },
  concat: { min: 1, max: 8, fn: (a) => a.map(toStr).join("").slice(0, 400) },
  format: {
    min: 1,
    max: 2,
    fn: (a) => {
      const v = n(a, 0);
      if (!Number.isFinite(v)) return "?";
      const d = a.length > 1 ? Math.max(0, Math.min(6, Math.round(n(a, 1)))) : 0;
      return v.toFixed(d);
    },
  },
  isSet: {
    min: 1,
    max: 1,
    fn: (a) => (typeof a[0] === "number" ? Number.isFinite(a[0]) : toBool(a[0])),
  },
} satisfies Record<string, OpDef>;

export type OpName = keyof typeof OPS;
export const OP_NAMES = Object.keys(OPS) as [OpName, ...OpName[]];

const MAX_DEPTH = 24;

export function evaluate(expr: Expr, env: Env, depth = 0): Value {
  if (depth > MAX_DEPTH) return NaN;
  if (typeof expr !== "object" || expr === null) return expr;
  if ("var" in expr) return Object.prototype.hasOwnProperty.call(env, expr.var) ? (env[expr.var] ?? NaN) : NaN;
  const def: OpDef | undefined = Object.prototype.hasOwnProperty.call(OPS, expr.op)
    ? OPS[expr.op]
    : undefined;
  if (!def || expr.args.length < def.min || expr.args.length > def.max) return NaN;
  return def.fn(expr.args.map((a) => evaluate(a, env, depth + 1)));
}

export const truthy = (expr: Expr, env: Env): boolean => toBool(evaluate(expr, env));
export const asNumber = toNum;
export const asString = toStr;
export const asBoolean = toBool;

export interface ExprProblem {
  path: string;
  message: string;
}

/** Static check: operator names, argument counts, depth and variable names. */
export function checkExpr(
  expr: Expr,
  known: ReadonlySet<string>,
  path: string,
  out: ExprProblem[],
  depth = 0,
): void {
  if (depth > MAX_DEPTH) {
    out.push({ path, message: `Expression is nested deeper than ${MAX_DEPTH} levels.` });
    return;
  }
  if (typeof expr !== "object" || expr === null) return;
  if ("var" in expr) {
    if (!known.has(expr.var))
      out.push({
        path: `${path}.var`,
        message: `Unknown variable "${expr.var}". Declare it in "variables", "derived" or an interaction at or before this point.`,
      });
    return;
  }
  const def: OpDef | undefined = Object.prototype.hasOwnProperty.call(OPS, expr.op)
    ? OPS[expr.op]
    : undefined;
  if (!def) {
    out.push({ path: `${path}.op`, message: `Operator "${String(expr.op)}" is not on the allowlist.` });
    return;
  }
  if (expr.args.length < def.min || expr.args.length > def.max)
    out.push({
      path: `${path}.args`,
      message: `Operator "${expr.op}" takes ${def.min === def.max ? def.min : `${def.min}–${def.max}`} argument(s), got ${expr.args.length}.`,
    });
  expr.args.forEach((a, i) => checkExpr(a, known, `${path}.args[${i}]`, out, depth + 1));
}

/** Numeric literals an expression compares a variable against (used for the transfer-leak check). */
export function comparedConstants(expr: Expr, out: number[] = []): number[] {
  if (typeof expr !== "object" || expr === null || "var" in expr) return out;
  if (expr.op === "eq" && expr.args.length === 2) {
    for (const a of expr.args) if (typeof a === "number") out.push(a);
  }
  expr.args.forEach((a) => comparedConstants(a, out));
  return out;
}
