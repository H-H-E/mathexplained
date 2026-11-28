import { parameterSpecs, type SceneKind } from './specs';
import { mapPoint, type Plot } from './geometry';

export interface SceneRendering {
  svg: string;
  summary: string;
  observations: Record<string, number | number[]>;
  table?: { headers: string[]; rows: (string | number)[][] };
}
export const ink = 'var(--scene-ink, #192d31)';
export const muted = 'var(--scene-muted, #526361)';
export const blue = 'var(--scene-blue, #2258ad)';
export const rust = 'var(--scene-rust, #ad4830)';
export const green = 'var(--scene-green, #286454)';
export const paper = 'var(--scene-paper, #fbfaf6)';
export const rule = 'var(--scene-rule, #c9d4d0)';
export const esc = (value: string | number) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const numberFormats = new Map<number, Intl.NumberFormat>();
export function formatNumber(value: number, digits = 3): string {
  let formatter = numberFormats.get(digits);
  if (!formatter) { formatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: digits }); numberFormats.set(digits, formatter); }
  return formatter.format(Math.abs(value) < 10 ** (-digits) / 2 ? 0 : Number(value.toFixed(digits)));
}
export const f = formatNumber;
/** Distinguish display rounding from floating-point noise without hiding small probabilities. */
export function isRounded(value: number, digits = 3): boolean {
  const rounded = Number(value.toFixed(digits));
  return Math.abs(value - rounded) > 8 * Number.EPSILON * Math.max(Math.abs(value), Math.abs(rounded));
}
export const relation = (value: number, digits = 3) => isRounded(value, digits) ? '≈' : '=';
export const displayNumber = (value: number, digits = 3) => `${isRounded(value, digits) ? '≈ ' : ''}${f(value, digits)}`;
export const verbalNumber = (value: number, digits = 3) => `${isRounded(value, digits) ? 'approximately ' : ''}${f(value, digits)}`;
export function exactFraction(numerator: number, denominator: number): string {
  if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator) || denominator === 0) throw new Error('Exact fraction requires integer counts and a nonzero denominator');
  if (denominator < 0) { numerator = -numerator; denominator = -denominator; }
  let a = Math.abs(numerator), b = denominator;
  while (b) [a, b] = [b, a % b];
  const divisor = a || 1;
  const top = numerator / divisor, bottom = denominator / divisor;
  return bottom === 1 ? String(top) : `${top}/${bottom}`;
}
export const text = (x: number, y: number, value: string | number, color = ink, size = 17, anchor = 'middle', extra = '') => `<text x="${f(x)}" y="${f(y)}" fill="${color}" font-size="${size}" text-anchor="${anchor}" ${extra}>${esc(value)}</text>`;
export const line = (x1: number, y1: number, x2: number, y2: number, color = ink, width = 2, extra = '') => `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" stroke="${color}" stroke-width="${width}" ${extra}/>`;
export const rect = (x: number, y: number, w: number, h: number, fill = 'none', stroke = ink, extra = '') => `<rect x="${f(x)}" y="${f(y)}" width="${f(Math.max(0, w))}" height="${f(Math.max(0, h))}" fill="${fill}" stroke="${stroke}" ${extra}/>`;
export const circle = (x: number, y: number, r: number, fill = blue, extra = '') => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}" ${extra}/>`;
export const path = (d: string, color = blue, width = 3, extra = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
export const polygon = (points: [number, number][], fill = 'none', stroke = ink, extra = '') => `<polygon points="${points.map(([x, y]) => `${f(x)},${f(y)}`).join(' ')}" fill="${fill}" stroke="${stroke}" ${extra}/>`;

export function validParameters(kind: SceneKind, input: Record<string, number>): Record<string, number> {
  const spec = parameterSpecs[kind];
  if (!spec) throw new Error('Unknown mathematical scene');
  if (Object.keys(input).some((key) => !Object.prototype.hasOwnProperty.call(spec, key))) throw new Error('Unknown mathematical parameter');
  const p: Record<string, number> = {};
  for (const [key, bounds] of Object.entries(spec)) {
    const value = input[key] ?? bounds.initial;
    if (!Number.isFinite(value) || value < bounds.min - 1e-9 || value > bounds.max + 1e-9 || Math.abs((value - bounds.min) / bounds.step - Math.round((value - bounds.min) / bounds.step)) > 1e-6) throw new Error(`Invalid ${key} in ${kind}`);
    p[key] = value;
  }
  if (kind === 'fraction-bars' && p.numerator! > p.denominator!) throw new Error('Part-whole numerator must not exceed denominator');
  return p;
}

export function axes(plot: Plot, options: { xStep?: number; yStep?: number; xLabel?: string; yLabel?: string } = {}) {
  const xStep = options.xStep ?? 1, yStep = options.yStep ?? 1;
  let svg = '';
  for (let x = Math.ceil(plot.xMin / xStep) * xStep; x <= plot.xMax + 1e-8; x += xStep) {
    const a = mapPoint(plot, x, plot.yMin), b = mapPoint(plot, x, plot.yMax);
    svg += line(a.x, a.y, b.x, b.y, rule, 0.7);
    svg += text(a.x, plot.top + plot.height + 23, f(x, 4), muted, 14);
  }
  for (let y = Math.ceil(plot.yMin / yStep) * yStep; y <= plot.yMax + 1e-8; y += yStep) {
    const a = mapPoint(plot, plot.xMin, y), b = mapPoint(plot, plot.xMax, y);
    svg += line(a.x, a.y, b.x, b.y, rule, 0.7);
    svg += text(plot.left - 12, a.y + 5, f(y, 4), muted, 14, 'end');
  }
  const yZero = Math.max(plot.yMin, Math.min(plot.yMax, 0));
  const xZero = Math.max(plot.xMin, Math.min(plot.xMax, 0));
  const xa = mapPoint(plot, plot.xMin, yZero), xb = mapPoint(plot, plot.xMax, yZero);
  const ya = mapPoint(plot, xZero, plot.yMin), yb = mapPoint(plot, xZero, plot.yMax);
  svg += line(xa.x, xa.y, xb.x, xb.y, ink, 1.5) + line(ya.x, ya.y, yb.x, yb.y, ink, 1.5);
  if (options.xLabel) svg += text(plot.left + plot.width, plot.top + plot.height + 46, options.xLabel, muted, 14, 'end');
  if (options.yLabel) svg += text(plot.left, plot.top - 14, options.yLabel, muted, 14, 'start');
  return svg;
}
export function curve(plot: Plot, fn: (x: number) => number, color = blue, width = 3, extra = '') {
  let d = '', active = false;
  const samples = 280;
  for (let i = 0; i <= samples; i++) {
    const x = plot.xMin + i / samples * (plot.xMax - plot.xMin), y = fn(x);
    if (!Number.isFinite(y) || y < plot.yMin || y > plot.yMax) { active = false; continue; }
    const point = mapPoint(plot, x, y);
    d += `${active ? 'L' : 'M'}${f(point.x)},${f(point.y)} `; active = true;
  }
  return path(d, color, width, extra);
}
export function dot(plot: Plot, x: number, y: number, color = blue, radius = 5) { const point = mapPoint(plot, x, y); return circle(point.x, point.y, radius, color, `stroke="${paper}" stroke-width="2"`); }

export function completeScene(kind: SceneKind, body: string, summary: string, observations: SceneRendering['observations'], table?: SceneRendering['table']): SceneRendering {
  const title = kind.replace(/-/g, ' ');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 380" role="img" aria-label="${esc(summary)}" font-family="IBM Plex Sans, system-ui, sans-serif" style="display:block;width:100%;height:auto"><title>${esc(title)}</title><desc>${esc(summary)}</desc>${body}</svg>`;
  return { svg, summary, observations, ...(table ? { table } : {}) };
}
