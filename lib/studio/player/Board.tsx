import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { bbox, resolveBoard, type Action, type BoardState, type Checkpoint, type Interaction, type Lesson, type RObj } from "../engine";

const TWEEN_KEYS = ["x", "y", "x2", "y2", "width", "height", "r", "size", "start", "end", "opacity", "cell", "length"] as const;
type Nums = Record<string, number>;

function numeric(o: RObj): Nums {
  const out: Nums = {};
  const rec = o as unknown as Record<string, unknown>;
  for (const k of TWEEN_KEYS) {
    const v = rec[k];
    if (typeof v === "number") out[k] = v;
  }
  if (o.type === "polygon")
    o.points.forEach((p, i) => {
      out[`p${i}x`] = p[0];
      out[`p${i}y`] = p[1];
    });
  return out;
}
function withNums(o: RObj, n: Nums): RObj {
  const next: Record<string, unknown> = { ...o };
  for (const k of TWEEN_KEYS) {
    const v = n[k];
    if (v !== undefined) next[k] = v;
  }
  if (o.type === "polygon") next["points"] = o.points.map((p, i) => [n[`p${i}x`] ?? p[0], n[`p${i}y`] ?? p[1]]);
  return next as RObj;
}
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

interface Anim {
  id: string;
  key: string;
  from: number;
  to: number;
  t0: number;
  dur: number;
}

/** Smoothly moves drawn objects toward the board state. The board state itself is never animated. */
function useTween(target: RObj[], motion: BoardState["motion"], instant: boolean): RObj[] {
  const shown = useRef(new Map<string, Nums>());
  const anims = useRef<Anim[]>([]);
  const lastSeq = useRef<number | null>(null);
  const [, setFrame] = useState(0);

  useLayoutEffect(() => {
    const animate = !instant && lastSeq.current !== null && motion.seq !== lastSeq.current && motion.ms > 0;
    lastSeq.current = motion.seq;
    const now = performance.now();
    const next: Anim[] = [];
    for (const o of target) {
      const prev = shown.current.get(o.id);
      const vals = numeric(o);
      for (const [key, to] of Object.entries(vals)) {
        const running = anims.current.find((a) => a.id === o.id && a.key === key);
        if (running && Math.abs(running.to - to) < 0.01) next.push(running);
        else if (animate && prev && prev[key] !== undefined && Math.abs((prev[key] ?? to) - to) > 0.01)
          next.push({ id: o.id, key, from: prev[key] ?? to, to, t0: now, dur: motion.ms });
      }
    }
    anims.current = next;
    if (next.length) setFrame((f) => f + 1);
  }, [target, motion.seq, motion.ms, instant]);

  useEffect(() => {
    if (!anims.current.length) return;
    const id = requestAnimationFrame(() => {
      const now = performance.now();
      anims.current = anims.current.filter((a) => now < a.t0 + a.dur);
      setFrame((f) => f + 1);
    });
    return () => cancelAnimationFrame(id);
  });

  const now = typeof performance === "undefined" ? 0 : performance.now();
  const out = target.map((o) => {
    const mine = anims.current.filter((a) => a.id === o.id);
    if (!mine.length) return o;
    const n = numeric(o);
    for (const a of mine) {
      const t = Math.min(1, Math.max(0, (now - a.t0) / a.dur));
      n[a.key] = a.from + (a.to - a.from) * ease(t);
    }
    return withNums(o, n);
  });
  useLayoutEffect(() => {
    const m = new Map<string, Nums>();
    for (const o of out) m.set(o.id, numeric(o));
    shown.current = m;
  });
  return out;
}

const col = (c: string | undefined, fallback = "ink") => `var(--mx-${c ?? fallback})`;

function sectorPath(o: Extract<RObj, { type: "sector" }>): string {
  const a0 = (o.start * Math.PI) / 180;
  const a1 = (o.end * Math.PI) / 180;
  const p = (a: number) => `${(o.x + o.r * Math.cos(a)).toFixed(2)} ${(o.y + o.r * Math.sin(a)).toFixed(2)}`;
  const large = Math.abs(o.end - o.start) > 180 ? 1 : 0;
  return `M ${o.x} ${o.y} L ${p(a0)} A ${o.r} ${o.r} 0 ${large} ${o.end > o.start ? 1 : 0} ${p(a1)} Z`;
}

function arrowHead(x1: number, y1: number, x2: number, y2: number, size: number): string {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const pt = (da: number) => `${(x2 - size * Math.cos(a + da)).toFixed(1)},${(y2 - size * Math.sin(a + da)).toFixed(1)}`;
  return `${x2.toFixed(1)},${y2.toFixed(1)} ${pt(0.42)} ${pt(-0.42)}`;
}

const fmtTick = (v: number) => String(Math.round(v * 1000) / 1000);

function Shape({ o }: { o: RObj }): ReactNode {
  const hl = o.highlight;
  const stroke = col(hl ?? o.color);
  const sw = (o.strokeWidth ?? 3) + (hl ? 2 : 0);
  const selected = o.selected === true;
  const fill = selected ? "var(--mx-teal)" : o.fill ? col(o.fill) : "none";
  const fillOpacity = selected ? 0.5 : (o.fillOpacity ?? 0.2);
  const common = {
    stroke, strokeWidth: sw, fill, fillOpacity, strokeLinecap: "round" as const, strokeLinejoin: "round" as const,
    ...(o.dash ? { strokeDasharray: `${sw * 2.2} ${sw * 2.4}` } : { pathLength: 1, className: "mx-stroke" }),
  };
  switch (o.type) {
    case "text": {
      const size = o.size ?? 28;
      return (
        <text x={o.x} y={o.y} fontSize={size} textAnchor={o.resolvedAnchor ?? o.anchor ?? "middle"} dominantBaseline="central"
          fill={stroke} className={o.style === "math" ? "mx-math" : "mx-label"} fontWeight={o.weight === "bold" || hl ? 700 : 500}>
          {o.text}
        </text>
      );
    }
    case "fraction": {
      const size = o.size ?? 28;
      const w = Math.max(o.num.length, o.den.length, 1) * size * 0.62 + size * 0.3;
      return (
        <g fill={stroke} className="mx-math" fontSize={size} textAnchor="middle" fontWeight={600}>
          <text x={o.x} y={o.y - size * 0.62} dominantBaseline="central">{o.num}</text>
          <line x1={o.x - w / 2} x2={o.x + w / 2} y1={o.y} y2={o.y} stroke={stroke} strokeWidth={Math.max(2, size / 12)} strokeLinecap="round" />
          <text x={o.x} y={o.y + size * 0.68} dominantBaseline="central">{o.den}</text>
        </g>
      );
    }
    case "line": {
      const head = sw * 3.2 + 6;
      return (
        <g>
          <line x1={o.x} y1={o.y} x2={o.x2} y2={o.y2} {...common} fill="none" />
          {(o.arrow === "end" || o.arrow === "both") && <polygon className="mx-head" points={arrowHead(o.x, o.y, o.x2, o.y2, head)} fill={stroke} />}
          {o.arrow === "both" && <polygon className="mx-head" points={arrowHead(o.x2, o.y2, o.x, o.y, head)} fill={stroke} />}
        </g>
      );
    }
    case "polygon":
      return <polygon points={o.points.map((p) => `${p[0] + o.x},${p[1] + o.y}`).join(" ")} {...common} />;
    case "rect":
      return <rect x={o.x} y={o.y} width={Math.max(0, o.width)} height={Math.max(0, o.height)} rx={o.rx ?? 0} {...common} />;
    case "circle":
      return <circle cx={o.x} cy={o.y} r={Math.max(0, o.r)} {...common} />;
    case "sector":
      return <path d={sectorPath(o)} {...common} />;
    case "grid": {
      const cols = Math.max(0, Math.round(o.cols));
      const rows = Math.max(0, Math.round(o.rows));
      const lines: ReactNode[] = [];
      for (let i = 0; i <= cols; i++) lines.push(<line key={`v${i}`} x1={o.x + i * o.cell} x2={o.x + i * o.cell} y1={o.y} y2={o.y + rows * o.cell} />);
      for (let j = 0; j <= rows; j++) lines.push(<line key={`h${j}`} x1={o.x} x2={o.x + cols * o.cell} y1={o.y + j * o.cell} y2={o.y + j * o.cell} />);
      return <g stroke={stroke} strokeWidth={o.strokeWidth ?? 1.5} strokeOpacity={0.7} strokeLinecap="round">{lines}</g>;
    }
    case "numberLine": {
      const n = Math.min(200, Math.max(1, Math.round((o.max - o.min) / o.step)));
      const every = o.labelEvery ?? 1;
      const ticks: ReactNode[] = [];
      for (let i = 0; i <= n; i++) {
        const x = o.x + (i / n) * o.length;
        ticks.push(<line key={`t${i}`} x1={x} x2={x} y1={o.y - 9} y2={o.y + 9} stroke={stroke} strokeWidth={2} strokeLinecap="round" />);
        if (i % every === 0) ticks.push(<text key={`l${i}`} x={x} y={o.y + 28} fontSize={20} textAnchor="middle" fill={stroke} className="mx-math">{fmtTick(o.min + i * o.step)}</text>);
      }
      return (
        <g>
          <line x1={o.x - 16} x2={o.x + o.length + 16} y1={o.y} y2={o.y} stroke={stroke} strokeWidth={sw} strokeLinecap="round" />
          {ticks}
        </g>
      );
    }
    case "axes": {
      const sx = (v: number) => o.x + ((v - o.xMin) / (o.xMax - o.xMin || 1)) * o.width;
      const sy = (v: number) => o.y + o.height - ((v - o.yMin) / (o.yMax - o.yMin || 1)) * o.height;
      const y0 = sy(Math.min(Math.max(0, o.yMin), o.yMax));
      const x0 = sx(Math.min(Math.max(0, o.xMin), o.xMax));
      const parts: ReactNode[] = [];
      for (let v = Math.ceil(o.xMin / o.xStep) * o.xStep, i = 0; v <= o.xMax + 1e-9 && i < 100; v += o.xStep, i++) {
        parts.push(<line key={`xt${i}`} x1={sx(v)} x2={sx(v)} y1={y0 - 6} y2={y0 + 6} stroke={stroke} strokeWidth={2} />);
        if (Math.abs(v) > 1e-9) parts.push(<text key={`xl${i}`} x={sx(v)} y={y0 + 24} fontSize={18} textAnchor="middle" fill={stroke} className="mx-math">{fmtTick(v)}</text>);
      }
      for (let v = Math.ceil(o.yMin / o.yStep) * o.yStep, i = 0; v <= o.yMax + 1e-9 && i < 100; v += o.yStep, i++) {
        parts.push(<line key={`yt${i}`} x1={x0 - 6} x2={x0 + 6} y1={sy(v)} y2={sy(v)} stroke={stroke} strokeWidth={2} />);
        if (Math.abs(v) > 1e-9) parts.push(<text key={`yl${i}`} x={x0 - 14} y={sy(v)} fontSize={18} textAnchor="end" dominantBaseline="central" fill={stroke} className="mx-math">{fmtTick(v)}</text>);
      }
      return (
        <g>
          <line x1={o.x} x2={o.x + o.width} y1={y0} y2={y0} stroke={stroke} strokeWidth={sw} strokeLinecap="round" />
          <line x1={x0} x2={x0} y1={o.y + o.height} y2={o.y} stroke={stroke} strokeWidth={sw} strokeLinecap="round" />
          <polygon points={arrowHead(o.x, y0, o.x + o.width, y0, 14)} fill={stroke} />
          <polygon points={arrowHead(x0, o.y + o.height, x0, o.y, 14)} fill={stroke} />
          {parts}
          {o.xLabel && <text x={o.x + o.width} y={y0 - 14} fontSize={20} textAnchor="end" fill={stroke} className="mx-label">{o.xLabel}</text>}
          {o.yLabel && <text x={x0 + 12} y={o.y + 6} fontSize={20} textAnchor="start" fill={stroke} className="mx-label">{o.yLabel}</text>}
        </g>
      );
    }
    case "counter": {
      const c = col(hl ?? o.color ?? "teal");
      const half = o.size / 2;
      return (
        <g>
          {o.shape === "box" ? (
            <rect x={o.x - half} y={o.y - half} width={o.size} height={o.size} rx={o.size * 0.16} fill={c} fillOpacity={selected ? 0.5 : 0.16} stroke={c} strokeWidth={sw} />
          ) : (
            <circle cx={o.x} cy={o.y} r={half} fill={c} fillOpacity={selected ? 0.5 : 0.16} stroke={c} strokeWidth={sw} />
          )}
          {o.label && (
            <text x={o.x} y={o.y} fontSize={o.size * 0.5} textAnchor="middle" dominantBaseline="central" fill={c} className="mx-math" fontWeight={700}>
              {o.label}
            </text>
          )}
        </g>
      );
    }
    case "group":
      return null;
  }
}

function describe(o: RObj): string {
  if (o.a11y) return o.a11y;
  if (o.type === "text") return o.text;
  if (o.type === "counter" && o.label) return `Counter ${o.label}`;
  return `${o.type} ${o.id}`;
}

interface Role {
  it: Extract<Interaction, { type: "select" | "tap" | "drag" }>;
}

export interface BoardProps {
  lesson: Lesson;
  board: BoardState;
  /** The open checkpoint, or null while narration plays (the board is then read-only). */
  checkpoint: Checkpoint | null;
  entrySeq: number;
  dispatch: (a: Action) => void;
  reducedMotion: boolean;
  children?: ReactNode;
}

export function Board({ lesson, board, checkpoint, entrySeq, dispatch, reducedMotion, children }: BoardProps) {
  const W = lesson.board.width;
  const H = lesson.board.height;
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [scale, setScale] = useState(1);
  const [focusId, setFocusId] = useState<string | null>(null);
  const dragRef = useRef<{ id: string; itId: string; dx: number; dy: number } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);

  const resolved = useMemo(() => resolveBoard(board, lesson.derived), [board, lesson.derived]);
  const shown = useTween(resolved, board.motion, reducedMotion);

  useEffect(() => {
    const el = svgRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setScale(el.getBoundingClientRect().width / W || 1));
    ro.observe(el);
    return () => ro.disconnect();
  }, [W]);

  const roles = useMemo(() => {
    const m = new Map<string, Role>();
    for (const it of checkpoint?.interactions ?? []) {
      if (it.type === "select" || it.type === "tap" || it.type === "drag") for (const t of it.targets) m.set(t, { it });
    }
    return m;
  }, [checkpoint]);

  const toBoard = (e: { clientX: number; clientY: number }) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r || !r.width) return { x: 0, y: 0 };
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };

  /**
   * Which interactive object a pointer means: the one under it, else the nearest one within a
   * finger-sized radius. Hit areas therefore never overlap, even when small counters sit side by side.
   */
  const pick = (e: { target: EventTarget; clientX: number; clientY: number }): { o: RObj; role: Role } | null => {
    const direct = (e.target as Element).closest?.("[data-id]")?.getAttribute("data-id");
    if (direct) {
      const role = roles.get(direct);
      const o = shown.find((x) => x.id === direct);
      if (role && o) return { o, role };
    }
    const p = toBoard(e);
    let best: { o: RObj; role: Role } | null = null;
    let bestD = 24 / scale;
    for (const o of shown) {
      const role = roles.get(o.id);
      if (!role || o.hidden) continue;
      const b = bbox(o);
      const d = Math.hypot(Math.max(b.x - p.x, 0, p.x - (b.x + b.w)), Math.max(b.y - p.y, 0, p.y - (b.y + b.h)));
      if (d < bestD) {
        bestD = d;
        best = { o, role };
      }
    }
    return best;
  };
  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    const hit = pick(e);
    if (!hit || hit.role.it.type !== "drag") return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = toBoard(e);
    const raw = board.objects[hit.o.id];
    dragRef.current = { id: hit.o.id, itId: hit.role.it.id, dx: (raw?.x ?? hit.o.x) - p.x, dy: (raw?.y ?? hit.o.y) - p.y };
    setDragging(hit.o.id);
  };
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const p = toBoard(e);
    dispatch({ type: "DRAG", interactionId: d.itId, objectId: d.id, x: p.x + d.dx, y: p.y + d.dy });
  };
  const onUp = () => {
    dragRef.current = null;
    setDragging(null);
  };
  const onClick = (e: MouseEvent<SVGSVGElement>) => {
    const hit = pick(e);
    if (hit && hit.role.it.type !== "drag") dispatch({ type: "TOGGLE", interactionId: hit.role.it.id, objectId: hit.o.id });
  };
  const onKey = (e: KeyboardEvent<SVGGElement>, o: RObj, role: Role) => {
    const it = role.it;
    if (it.type !== "drag") {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        dispatch({ type: "TOGGLE", interactionId: it.id, objectId: o.id });
      }
      return;
    }
    const step = it.snap ?? 20;
    const delta: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const d = delta[e.key];
    const raw = board.objects[o.id];
    if (d && raw) {
      e.preventDefault();
      dispatch({ type: "DRAG", interactionId: it.id, objectId: o.id, x: raw.x + d[0], y: raw.y + d[1] });
    } else if ((e.key === "Enter" || e.key === " ") && it.zones?.length) {
      e.preventDefault();
      dispatch({ type: "ZONE_CYCLE", interactionId: it.id, objectId: o.id });
    }
  };

  const focused = focusId ? shown.find((o) => o.id === focusId) : undefined;

  return (
    <div className="mx-stage" style={{ "--mx-aspect": `${W} / ${H}`, "--mx-ratio": W / H } as CSSProperties}>
      <svg ref={svgRef} className="mx-svg" viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`Whiteboard: ${lesson.title}`} data-reduced={reducedMotion ? "1" : "0"}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onClick={onClick}>
        <g key={board.clearSeq} className="mx-layer">
          {shown.map((o) => {
            if (o.hidden || o.type === "group") return null;
            const role = roles.get(o.id);
            const b = bbox(o);
            const animClass = !reducedMotion && o.anim ? (o.anim === "draw" && !o.dash ? "mx-draw" : o.anim === "write" ? "mx-write" : "mx-fade") : "";
            const style = { "--mx-dur": `${o.animMs ?? 500}ms` } as CSSProperties;
            const outer = { opacity: (o.opacity ?? 1) * (o.removed ? 0.16 : 1) };
            const inner = (
              <g key={`${o.id}:${o.animSeq ?? 0}`} className={`${animClass} ${o.highlight ? "mx-hl" : ""}`} style={style}>
                <Shape o={o} />
              </g>
            );
            if (!role) return <g key={o.id} data-id={o.id} style={outer} pointerEvents="none">{inner}</g>;
            const isDrag = role.it.type === "drag";
            const pad = isDrag && o.type === "line" ? 14 : 2;
            const pressed = role.it.type === "select" ? o.selected === true : role.it.type === "tap" ? o.removed === true : undefined;
            const name = describe(o);
            const label = isDrag
              ? `${name}. Draggable. Use the arrow keys to move it${role.it.type === "drag" && role.it.zones?.length ? ", or press Enter to send it to the next tray" : ""}.`
              : role.it.type === "tap" ? `${name}${pressed ? ", removed. Press to put it back" : ". Press to remove"}`
              : `${name}${pressed ? ", shaded" : ", not shaded"}`;
            return (
              <g key={o.id} data-id={o.id} data-testid={`obj-${o.id}`} className={`mx-act ${isDrag ? "mx-grab" : "mx-tap"} ${dragging === o.id ? "mx-dragging" : ""}`}
                style={outer} role="button" tabIndex={0} aria-label={label} {...(pressed !== undefined ? { "aria-pressed": pressed } : {})}
                onFocus={() => setFocusId(o.id)} onBlur={() => setFocusId((f) => (f === o.id ? null : f))}
                onKeyDown={(e) => onKey(e, o, role)}>
                {inner}
                {isDrag && o.type === "line" && <circle cx={o.x} cy={o.y} r={11} fill="var(--mx-orange)" />}
                {isDrag && o.type === "line" && <circle cx={o.x2} cy={o.y2} r={11} fill="var(--mx-orange)" />}
                <rect className="mx-hit" x={b.x - pad} y={b.y - pad} width={b.w + pad * 2} height={b.h + pad * 2} fill="transparent" />
              </g>
            );
          })}
          {focused && !focused.hidden && (() => {
            const b = bbox(focused);
            return <rect className="mx-focus" x={b.x - 7} y={b.y - 7} width={b.w + 14} height={b.h + 14} rx={8} fill="none" pointerEvents="none" />;
          })()}
        </g>
      </svg>
      <div className="mx-overlay" key={entrySeq}>{children}</div>
    </div>
  );
}
