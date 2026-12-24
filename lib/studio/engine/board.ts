/**
 * Board state: a pure, deterministic reduction of declarative commands.
 * The same commands applied in the same order always give the same board,
 * which is what makes replay, back, reset and branch snapshots possible.
 */
import { asBoolean, asNumber, asString, evaluate, type Env, type Value } from "./expr";
import type { BoardObject, Color, Command, Lesson } from "./schema";

export type RObj = BoardObject & {
  selected?: boolean;
  removed?: boolean;
  highlight?: Color;
  /** Render hints only: which entrance animation to (re)play. */
  anim?: "draw" | "fade" | "write";
  animSeq?: number;
  animMs?: number;
  /** Set by resolveBoard for attached text. */
  resolvedAnchor?: "start" | "middle" | "end";
};

export interface BoardState {
  objects: Readonly<Record<string, RObj>>;
  order: readonly string[];
  vars: Readonly<Record<string, Value>>;
  /** Bumped on every command batch; ms is how long moves in that batch should take. */
  motion: { seq: number; ms: number };
  clearSeq: number;
}

export type Derived = Lesson["derived"];
export type Report = (message: string) => void;

export function emptyBoard(lesson: Pick<Lesson, "variables">): BoardState {
  return { objects: {}, order: [], vars: { ...(lesson.variables ?? {}) }, motion: { seq: 0, ms: 0 }, clearSeq: 0 };
}

export function computeEnv(vars: Readonly<Record<string, Value>>, derived: Derived): Env {
  const env: Env = { ...vars };
  for (const d of derived ?? []) env[d.name] = evaluate(d.value, env);
  return env;
}

const list = (t: string | string[]): string[] => (typeof t === "string" ? [t] : t);
const sec = (s: number | undefined, fallback: number) => Math.round((s ?? fallback) * 1000);

function addObject(s: BoardState, obj: RObj, report?: Report): BoardState {
  if (s.objects[obj.id]) {
    report?.(`An object with id "${obj.id}" is already on the board.`);
    return s;
  }
  return { ...s, objects: { ...s.objects, [obj.id]: obj }, order: [...s.order, obj.id] };
}

function patch(s: BoardState, ids: string[], fn: (o: RObj) => RObj, report?: Report): BoardState {
  const objects = { ...s.objects };
  for (const id of ids) {
    const o = objects[id];
    if (!o) {
      report?.(`Target "${id}" is not on the board at this point.`);
      continue;
    }
    objects[id] = fn(o);
  }
  return { ...s, objects };
}

const withAnim = (o: RObj, anim: "draw" | "fade" | "write", ms: number): RObj => ({
  ...o,
  hidden: false,
  anim,
  animSeq: (o.animSeq ?? 0) + 1,
  animMs: ms,
});

export function applyCommand(s: BoardState, c: Command, derived: Derived, report?: Report): BoardState {
  switch (c.cmd) {
    case "add": {
      const mode = c.animate ?? "fade";
      const obj: RObj = mode === "none" ? c.object : withAnim(c.object, mode, sec(c.duration, mode === "draw" ? 0.9 : 0.4));
      return addObject(s, obj, report);
    }
    case "remove": {
      const ids = new Set(list(c.target));
      for (const id of ids) if (!s.objects[id]) report?.(`Target "${id}" is not on the board at this point.`);
      const objects: Record<string, RObj> = {};
      for (const id of s.order) {
        const o = s.objects[id];
        if (o && !ids.has(id)) objects[id] = o;
      }
      return { ...s, objects, order: s.order.filter((id) => !ids.has(id)) };
    }
    case "draw":
      return patch(s, list(c.target), (o) => withAnim(o, o.type === "text" || o.type === "fraction" ? "write" : "draw", sec(c.duration, 0.9)), report);
    case "reveal":
      return patch(s, list(c.target), (o) => withAnim(o, "fade", sec(c.duration, 0.4)), report);
    case "hide":
      return patch(s, list(c.target), (o) => ({ ...o, hidden: true }), report);
    case "move":
      return patch(
        s,
        list(c.target),
        (o) => {
          const dx = c.to ? c.to.x - o.x : (c.by?.dx ?? 0);
          const dy = c.to ? c.to.y - o.y : (c.by?.dy ?? 0);
          const moved = { ...o, x: o.x + dx, y: o.y + dy };
          return moved.type === "line" ? { ...moved, x2: moved.x2 + dx, y2: moved.y2 + dy } : moved;
        },
        report,
      );
    case "transform":
      return patch(
        s,
        list(c.target),
        (o) => {
          const next: Record<string, unknown> = { ...o };
          for (const [k, v] of Object.entries(c.props ?? {})) {
            if (k in o || k === "opacity") next[k] = v;
            else report?.(`"${o.id}" (${o.type}) has no "${k}" to transform.`);
          }
          if (c.points) {
            if (o.type === "polygon") next["points"] = c.points;
            else report?.(`"${o.id}" is not a polygon, so "points" cannot be transformed.`);
          }
          return next as RObj;
        },
        report,
      );
    case "style":
      return patch(
        s,
        list(c.target),
        (o) => ({
          ...o,
          ...(c.color !== undefined ? { color: c.color } : {}),
          ...(c.fill !== undefined ? { fill: c.fill } : {}),
          ...(c.fillOpacity !== undefined ? { fillOpacity: c.fillOpacity } : {}),
          ...(c.dash !== undefined ? { dash: c.dash } : {}),
        }),
        report,
      );
    case "highlight":
      return patch(
        s,
        list(c.target),
        (o) => {
          if (c.off) {
            const { highlight: _drop, ...rest } = o;
            return rest as RObj;
          }
          return { ...o, highlight: c.color ?? "orange" };
        },
        report,
      );
    case "label": {
      if (!s.objects[c.target]) report?.(`Target "${c.target}" is not on the board at this point.`);
      return addObject(
        s,
        withAnim(
          {
            id: c.id, type: "text", x: 0, y: 0, text: c.text, size: c.size ?? 26, color: c.color ?? "ink",
            attach: { to: c.target, side: c.side, ...(c.gap !== undefined ? { gap: c.gap } : {}) },
          },
          "fade",
          400,
        ),
        report,
      );
    }
    case "write":
      return patch(
        s,
        [c.target],
        (o) => {
          if (o.type !== "text") {
            report?.(`"${o.id}" is not a text object, so it cannot be written to.`);
            return o;
          }
          return withAnim({ ...o, text: c.text }, "write", sec(c.duration, 0.7));
        },
        report,
      );
    case "set": {
      const value = evaluate(c.value, computeEnv(s.vars, derived));
      return { ...s, vars: { ...s.vars, [c.variable]: value } };
    }
    case "clear":
      return { ...s, objects: {}, order: [], clearSeq: s.clearSeq + 1 };
  }
}

export function applyCommands(s: BoardState, cmds: readonly Command[], derived: Derived, report?: Report): BoardState {
  if (cmds.length === 0) return s;
  let ms = 0;
  let next = s;
  for (const c of cmds) {
    if (c.cmd === "move" || c.cmd === "transform" || c.cmd === "set") ms = Math.max(ms, sec(c.duration, 0.6));
    next = applyCommand(next, c, derived, report);
  }
  return { ...next, motion: { seq: s.motion.seq + 1, ms } };
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function bbox(o: RObj): Box {
  switch (o.type) {
    case "text": {
      const size = o.size ?? 28;
      const w = Math.max(size * 0.6, o.text.length * size * 0.52);
      const anchor = o.resolvedAnchor ?? o.anchor ?? "middle";
      const x = anchor === "start" ? o.x : anchor === "end" ? o.x - w : o.x - w / 2;
      return { x, y: o.y - size * 0.6, w, h: size * 1.2 };
    }
    case "fraction": {
      const size = o.size ?? 28;
      const w = Math.max(o.num.length, o.den.length, 1) * size * 0.6 + size * 0.4;
      return { x: o.x - w / 2, y: o.y - size * 1.2, w, h: size * 2.4 };
    }
    case "line":
      return { x: Math.min(o.x, o.x2), y: Math.min(o.y, o.y2), w: Math.abs(o.x2 - o.x), h: Math.abs(o.y2 - o.y) };
    case "polygon": {
      const xs = o.points.map((p) => p[0] + o.x);
      const ys = o.points.map((p) => p[1] + o.y);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
    }
    case "rect":
    case "axes":
      return { x: o.x, y: o.y, w: o.width, h: o.height };
    case "circle":
    case "sector":
      return { x: o.x - o.r, y: o.y - o.r, w: o.r * 2, h: o.r * 2 };
    case "numberLine":
      return { x: o.x, y: o.y - 14, w: o.length, h: 44 };
    case "grid":
      return { x: o.x, y: o.y, w: o.cols * o.cell, h: o.rows * o.cell };
    case "counter":
      return { x: o.x - o.size / 2, y: o.y - o.size / 2, w: o.size, h: o.size };
    case "group":
      return { x: o.x, y: o.y, w: 0, h: 0 };
  }
}

const NUMERIC_BIND = new Set(["x", "y", "x2", "y2", "width", "height", "r", "size", "start", "end", "cols", "rows", "cell", "length", "opacity"]);

/** Board objects with bindings, group offsets and attachments applied (absolute coordinates). */
export function resolveBoard(s: BoardState, derived: Derived): RObj[] {
  const env = computeEnv(s.vars, derived);
  const bound = new Map<string, RObj>();
  for (const id of s.order) {
    const o = s.objects[id];
    if (!o) continue;
    if (!o.bind) {
      bound.set(id, o);
      continue;
    }
    const next: Record<string, unknown> = { ...o };
    for (const [prop, expr] of Object.entries(o.bind)) {
      if (expr === undefined) continue;
      const v = evaluate(expr, env);
      if (prop === "hidden") next[prop] = asBoolean(v);
      else if (NUMERIC_BIND.has(prop)) {
        const num = asNumber(v);
        if (Number.isFinite(num) && (prop in o || prop === "opacity")) next[prop] = num;
      } else if (prop in o) next[prop] = asString(v);
    }
    bound.set(id, next as RObj);
  }
  const placed = new Map<string, RObj>();
  for (const [id, o] of bound) {
    let dx = 0;
    let dy = 0;
    let hidden = o.hidden === true;
    let removed = o.removed === true;
    let highlight = o.highlight;
    let opacity = o.opacity ?? 1;
    let parent = o.group;
    for (let depth = 0; parent && depth < 8; depth++) {
      const g = bound.get(parent);
      if (!g) break;
      dx += g.x;
      dy += g.y;
      hidden = hidden || g.hidden === true;
      removed = removed || g.removed === true;
      highlight = highlight ?? g.highlight;
      opacity *= g.opacity ?? 1;
      parent = g.group;
    }
    let out: RObj = { ...o, x: o.x + dx, y: o.y + dy, hidden, removed, opacity };
    if (highlight) out = { ...out, highlight };
    if (out.type === "line") out = { ...out, x2: out.x2 + dx, y2: out.y2 + dy };
    placed.set(id, out);
  }
  for (const [id, o] of placed) {
    if (o.type !== "text" || !o.attach) continue;
    const target = placed.get(o.attach.to);
    if (!target) continue;
    const b = bbox(target);
    const gap = o.attach.gap ?? 14;
    const size = o.size ?? 26;
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    const pos =
      o.attach.side === "top" ? { x: cx, y: b.y - gap - size * 0.4, a: "middle" as const }
      : o.attach.side === "bottom" ? { x: cx, y: b.y + b.h + gap + size * 0.4, a: "middle" as const }
      : o.attach.side === "left" ? { x: b.x - gap, y: cy, a: "end" as const }
      : o.attach.side === "right" ? { x: b.x + b.w + gap, y: cy, a: "start" as const }
      : { x: cx, y: cy, a: "middle" as const };
    placed.set(id, { ...o, x: pos.x, y: pos.y, resolvedAnchor: pos.a, hidden: o.hidden === true || target.hidden === true });
  }
  return s.order.flatMap((id) => {
    const o = placed.get(id);
    return o ? [o] : [];
  });
}
