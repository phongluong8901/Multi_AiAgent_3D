/**
 * Safe Arithmetic Expression Evaluator for CAD Parametric Variables (fx).
 * Supports +, -, *, /, parentheses, unary minus, numeric literals, and named
 * parameters WITHOUT using eval() or Function().
 */

export interface ParamEntry {
  name: string;
  value: number;
}

export function evalParamExpr(expr: string | number, params: ParamEntry[]): number | null {
  if (typeof expr === "number") return Number.isFinite(expr) ? expr : null;
  const src = String(expr || "").trim();
  if (!src) return null;

  const varMap = new Map<string, number>();
  for (const p of params) {
    if (p.name.trim() && Number.isFinite(p.value)) {
      varMap.set(p.name.trim(), p.value);
    }
  }

  // Tokenize
  const tokens: Array<{ t: "num" | "id" | "op" | "lp" | "rp"; v: string }> = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let s = "";
      while (i < src.length && /[0-9.]/.test(src[i])) s += src[i++];
      tokens.push({ t: "num", v: s });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let s = "";
      while (i < src.length && /[a-zA-Z0-9_]/.test(src[i])) s += src[i++];
      tokens.push({ t: "id", v: s });
      continue;
    }
    if (ch === "+" || ch === "-" || ch === "*" || ch === "/") {
      tokens.push({ t: "op", v: ch });
      i++;
      continue;
    }
    if (ch === "(") {
      tokens.push({ t: "lp", v: "(" });
      i++;
      continue;
    }
    if (ch === ")") {
      tokens.push({ t: "rp", v: ")" });
      i++;
      continue;
    }
    return null;
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpr(): number | null {
    let left = parseTerm();
    if (left === null) return null;
    while (peek()?.t === "op" && (peek()!.v === "+" || peek()!.v === "-")) {
      const op = consume()!.v;
      const right = parseTerm();
      if (right === null) return null;
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number | null {
    let left = parseUnary();
    if (left === null) return null;
    while (peek()?.t === "op" && (peek()!.v === "*" || peek()!.v === "/")) {
      const op = consume()!.v;
      const right = parseUnary();
      if (right === null) return null;
      if (op === "/") {
        if (Math.abs(right) < 1e-9) return null;
        left = left / right;
      } else {
        left = left * right;
      }
    }
    return left;
  }

  function parseUnary(): number | null {
    if (peek()?.t === "op" && peek()!.v === "-") {
      consume();
      const v = parseUnary();
      return v === null ? null : -v;
    }
    if (peek()?.t === "op" && peek()!.v === "+") {
      consume();
      return parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary(): number | null {
    const tk = peek();
    if (!tk) return null;
    if (tk.t === "num") {
      consume();
      const n = Number(tk.v);
      return Number.isFinite(n) ? n : null;
    }
    if (tk.t === "id") {
      consume();
      const v = varMap.get(tk.v);
      return v !== undefined ? v : null;
    }
    if (tk.t === "lp") {
      consume();
      const inner = parseExpr();
      if (inner === null || peek()?.t !== "rp") return null;
      consume();
      return inner;
    }
    return null;
  }

  const out = parseExpr();
  if (out === null || pos !== tokens.length || !Number.isFinite(out)) return null;
  return Number(out.toFixed(4));
}

import type { CadParameter, CadPartDocument } from "../types/robocad";

const POSITIVE_ENTITY_FIELDS = new Set(["width", "height", "radius", "rx", "ry", "length"]);
const POSITIVE_FEATURE_FIELDS = new Set(["height_mm", "depth_mm", "radius_mm", "distance_mm", "wall_thickness_mm"]);

export function resolveParameters(params: CadParameter[]): CadParameter[] {
  const working = params.map((p) => ({ ...p }));
  // Run 3 passes so dependent expressions (e.g. w=120, h=w*0.5, r=h*0.1) converge cleanly
  for (let pass = 0; pass < 3; pass++) {
    const entries = working.map((p) => ({ name: p.name, value: p.value_mm }));
    for (let i = 0; i < working.length; i++) {
      const val = evalParamExpr(working[i].expr, entries);
      if (val !== null) {
        working[i] = { ...working[i], value_mm: val };
        entries[i] = { name: working[i].name, value: val };
      }
    }
  }
  return working;
}

export function applyParametersToPart(
  part: CadPartDocument,
  rawParams: CadParameter[]
): Partial<CadPartDocument> {
  const resolved = resolveParameters(rawParams);
  const entries = resolved.map((p) => ({ name: p.name, value: p.value_mm }));

  const nextSketches = part.sketches.map((sk) => ({
    ...sk,
    entities: sk.entities.map((ent) => {
      if (!ent.exprs) return ent;
      const patch: Record<string, number> = {};
      for (const [k, expr] of Object.entries(ent.exprs)) {
        if (!expr.trim()) continue;
        const val = evalParamExpr(expr, entries);
        if (val !== null) {
          patch[k] = POSITIVE_ENTITY_FIELDS.has(k) ? Math.max(0.5, val) : val;
        }
      }
      return Object.keys(patch).length > 0 ? { ...ent, ...patch } : ent;
    }),
  }));

  const nextFeatures = part.features.map((feat) => {
    if (!feat.exprs) return feat;
    const patch: Record<string, number> = {};
    for (const [k, expr] of Object.entries(feat.exprs)) {
      if (!expr.trim()) continue;
      const val = evalParamExpr(expr, entries);
      if (val !== null) {
        patch[k] = POSITIVE_FEATURE_FIELDS.has(k) ? Math.max(0.2, val) : val;
      }
    }
    return Object.keys(patch).length > 0 ? { ...feat, ...patch } : feat;
  });

  return {
    parameters: resolved,
    sketches: nextSketches,
    features: nextFeatures,
  };
}
