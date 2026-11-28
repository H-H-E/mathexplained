export interface Point { x: number; y: number }
export interface Plot { left: number; top: number; width: number; height: number; xMin: number; xMax: number; yMin: number; yMax: number }

export function finite(value: number, label = 'value'): number {
  if (!Number.isFinite(value)) throw new Error(`${label} must be finite`);
  return value;
}
export function mapPoint(plot: Plot, x: number, y: number): Point {
  return { x: plot.left + (x - plot.xMin) / (plot.xMax - plot.xMin) * plot.width, y: plot.top + plot.height - (y - plot.yMin) / (plot.yMax - plot.yMin) * plot.height };
}
export function polynomialValue(a: number, h: number, k: number, x: number) { return a * (x - h) ** 2 + k; }
export function triangleValues(a: number, b: number) {
  if (!(a > 0 && b > 0)) throw new Error('Right triangle legs must be positive');
  return { a, b, c: Math.hypot(a, b), area: a * b / 2, squareA: a * a, squareB: b * b, squareC: a * a + b * b };
}
export function binomialPmf(n: number, p: number): number[] {
  if (!Number.isInteger(n) || n < 1 || n > 100 || p < 0 || p > 1 || !Number.isFinite(p)) throw new Error('Invalid binomial parameters');
  if (p === 0 || p === 1) return Array.from({ length: n + 1 }, (_, k) => k === (p === 0 ? 0 : n) ? 1 : 0);
  let coefficient = 1;
  return Array.from({ length: n + 1 }, (_, k) => {
    if (k) coefficient = coefficient * (n - k + 1) / k;
    return coefficient * p ** k * (1 - p) ** (n - k);
  });
}
export function summaryStatistics(values: number[]) {
  if (!values.length || values.some((v) => !Number.isFinite(v))) throw new Error('Observations must be finite and nonempty');
  const ordered = [...values].sort((a, b) => a - b);
  const middle = Math.floor(values.length / 2);
  return { mean: values.reduce((a, b) => a + b, 0) / values.length, median: values.length % 2 ? ordered[middle]! : (ordered[middle - 1]! + ordered[middle]!) / 2, sum: values.reduce((a, b) => a + b, 0), min: ordered[0]!, max: ordered.at(-1)!, ordered };
}
export function riemannSums(n: number, b: number) {
  if (!Number.isInteger(n) || n < 1 || !(b > 0)) throw new Error('Riemann partition needs positive width and an integer count');
  const dx = b / n;
  let left = 0, right = 0;
  for (let i = 0; i < n; i++) { left += (i * dx) ** 2 * dx; right += ((i + 1) * dx) ** 2 * dx; }
  return { left, right, exact: b ** 3 / 3, dx };
}
export function circlePoint(angleDegrees: number) { const radians = angleDegrees * Math.PI / 180; return { x: Math.cos(radians), y: Math.sin(radians), radians }; }
export function secantValues(x: number, h: number) {
  if (!Number.isFinite(x) || !Number.isFinite(h) || h === 0) throw new Error('Secant separation must be nonzero and inputs finite');
  return { x, h, y: x * x, nextX: x + h, nextY: (x + h) ** 2, secantSlope: 2 * x + h, tangentSlope: 2 * x };
}
