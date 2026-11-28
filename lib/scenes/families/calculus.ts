import type { SceneKind } from '../specs';
import { ink, muted, blue, rust, green, paper, rule, esc, f, relation, displayNumber, verbalNumber, text, line, rect, circle, path, polygon, validParameters, axes, curve, dot, completeScene, type SceneRendering } from '../shared';
import { binomialPmf, circlePoint, mapPoint, polynomialValue, riemannSums, secantValues, summaryStatistics, triangleValues, type Plot } from '../geometry';

export function renderCalculus(kind: SceneKind, parameters: Record<string,number>): SceneRendering {
  const p = validParameters(kind, parameters);
  let body = '', summary = '', observations: SceneRendering['observations'] = {}, table: SceneRendering['table'];
  if (kind === 'derivative') {
    const values = secantValues(p.x!, p.h!), { x, h, y, nextX, nextY, secantSlope, tangentSlope } = values;
    const xMin = Math.min(-3.5, x - 1), xMax = Math.max(3.5, nextX + 0.5), yMax = Math.max(10, nextY + 1), plot: Plot = { left: 85, top: 55, width: 480, height: 238, xMin, xMax, yMin: -1, yMax };
    body = text(320, 26, 'f(x) = x² · two points approach one', ink, 22) + axes(plot, { xStep: 1, yStep: yMax > 15 ? 5 : 2 }) + curve(plot, (t) => t * t, ink, 2.5)
      + curve(plot, (t) => y + secantSlope * (t - x), blue, 2.5) + curve(plot, (t) => y + tangentSlope * (t - x), rust, 2, 'stroke-dasharray="6 5"')
      + dot(plot, x, y, rust) + dot(plot, nextX, nextY, blue)
      + text(320, 337, `Secant: 2x + h = ${f(secantSlope)} · tangent: 2x = ${f(tangentSlope)}`, ink, 19)
      + text(320, 362, `h = ${f(h)}; the secant is still an approximation`, muted, 16);
    summary = `For f(x) = x squared, the first point is (${f(x)}, ${f(y, 4)}) and the second is (${f(nextX)}, ${f(nextY, 4)}). Their secant slope is 2x + h = ${f(secantSlope)}. The exact derivative is 2x = ${f(tangentSlope)}. As nonzero h approaches zero, the difference in slopes approaches zero.`;
    observations = { ...values, slopeError: secantSlope - tangentSlope };
    table = { headers: ['Point', 'x', 'f(x)'], rows: [['Fixed', f(x, 2), displayNumber(y, 4)], ['Moving', f(nextX, 2), displayNumber(nextY, 4)]] };
  } else if (kind === 'riemann') {
    const n = p.n!, b = p.b!, sums = riemannSums(n, b), plot: Plot = { left: 80, top: 58, width: 490, height: 230, xMin: 0, xMax: b * 1.06, yMin: 0, yMax: b * b * 1.1 };
    body = text(320, 28, `Area under y = x² from 0 to ${f(b)}`, ink, 23) + axes(plot, { xStep: b <= 1 ? 0.25 : 0.5, yStep: Math.max(0.25, Math.ceil(b * b / 5)) });
    const width = plot.width / plot.xMax * sums.dx;
    for (let i = 0; i < n; i++) {
      const leftHeight = (i * sums.dx) ** 2, rightHeight = ((i + 1) * sums.dx) ** 2, start = mapPoint(plot, i * sums.dx, rightHeight), lower = mapPoint(plot, i * sums.dx, leftHeight);
      body += rect(start.x, start.y, width, plot.top + plot.height - start.y, rust, rust, 'fill-opacity="0.055" stroke-width="0.6"');
      body += rect(lower.x, lower.y, width, plot.top + plot.height - lower.y, blue, blue, 'fill-opacity="0.2" stroke-width="0.6"');
    }
    body += curve(plot, (x) => x * x, ink, 2.5) + text(320, 332, `L ${relation(sums.left)} ${f(sums.left)} · I ${relation(sums.exact)} ${f(sums.exact)} · R ${relation(sums.right)} ${f(sums.right)}`, ink, 20)
      + text(320, 359, `Left sum ≤ exact area ≤ right sum · ${n} rectangles`, muted, 16);
    summary = `Using ${n} equal rectangles of width ${verbalNumber(sums.dx)}, the left sum L is ${verbalNumber(sums.left)} and the right sum R is ${verbalNumber(sums.right)}. The integral I is exactly b cubed divided by 3, which is ${verbalNumber(sums.exact)}. Since x squared is increasing for x from 0 to ${f(b)}, the left sum is a lower bound and the right sum is an upper bound. The ≈ symbol marks rounded values.`;
    observations = { n, b, ...sums, errorGap: sums.right - sums.left };
    table = { headers: ['Method', 'Area (≈ marks rounding)'], rows: [['Left endpoints', displayNumber(sums.left, 5)], ['Integral b³/3', displayNumber(sums.exact, 5)], ['Right endpoints', displayNumber(sums.right, 5)]] };
  } else throw new Error('Wrong mathematical scene family');
  return completeScene(kind,body,summary,observations,table);
}
