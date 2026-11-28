import type { SceneKind } from '../specs';
import { ink, muted, blue, rust, green, paper, rule, esc, f, exactFraction, text, line, rect, circle, path, polygon, validParameters, axes, curve, dot, completeScene, type SceneRendering } from '../shared';
import { binomialPmf, circlePoint, mapPoint, polynomialValue, riemannSums, secantValues, summaryStatistics, triangleValues, type Plot } from '../geometry';

export function renderAlgebra(kind: SceneKind, parameters: Record<string,number>): SceneRendering {
  const p = validParameters(kind, parameters);
  let body = '', summary = '', observations: SceneRendering['observations'] = {}, table: SceneRendering['table'];
  if (kind === 'balance') {
    const coefficient = p.coefficient!, constant = p.constant!, target = p.target!, difference = target - constant, solution = difference / coefficient;
    const exactSolution = exactFraction(difference, coefficient);
    const sign = constant < 0 ? '−' : '+';
    body = text(320, 46, `${coefficient}x ${sign} ${Math.abs(constant)} = ${target}`, ink, 29)
      + rect(63, 87, 226, 65, blue, blue, 'fill-opacity="0.06"') + rect(351, 87, 226, 65, rust, rust, 'fill-opacity="0.06"')
      + text(176, 129, `${coefficient}x ${sign} ${Math.abs(constant)}`, blue, 25) + text(464, 129, target, rust, 25) + text(320, 129, '=', ink, 25)
      + text(320, 193, `${constant < 0 ? 'Add' : 'Subtract'} ${Math.abs(constant)} on both sides`, muted, 17)
      + text(320, 238, `${coefficient}x = ${difference}`, ink, 25)
      + text(320, 276, `Divide both sides by ${coefficient}`, muted, 17)
      + text(320, 324, `x = ${exactSolution}`, green, 30)
      + text(320, 357, `Check: ${coefficient} × (${exactSolution}) ${sign} ${Math.abs(constant)} = ${target}`, muted, 16);
    summary = `Solve ${coefficient}x ${constant < 0 ? 'minus' : 'plus'} ${Math.abs(constant)} = ${target}. Apply the same inverse operation to both sides: ${coefficient}x = ${difference}, then x = ${exactSolution}. Signed algebra terms are symbolic quantities, not physical negative masses.`;
    observations = { coefficient, constant, target, difference, solution, substituted: coefficient * solution + constant };
    table = { headers: ['Operation', 'Left side', 'Right side'], rows: [['Original', `${coefficient}x ${sign} ${Math.abs(constant)}`, target], ['Remove constant', `${coefficient}x`, difference], ['Divide by coefficient', 'x', exactSolution]] };
  } else if (kind === 'coordinate-line') {
    const slope = p.slope!, intercept = p.intercept!;
    const plot: Plot = { left: 93, top: 48, width: 440, height: 242, xMin: -5, xMax: 5, yMin: -6, yMax: 6 };
    body = axes(plot, { xStep: 2, yStep: 2 }) + curve(plot, (x) => slope * x + intercept) + dot(plot, 0, intercept);
    const run = Math.min(1, (5.5 - Math.abs(intercept)) / Math.max(Math.abs(slope), 0.1));
    const x2 = slope * intercept > 0 ? -run : run, y2 = slope * x2 + intercept;
    const a = mapPoint(plot, 0, intercept), b = mapPoint(plot, x2, intercept), c = mapPoint(plot, x2, y2);
    body += line(a.x, a.y, b.x, b.y, green, 2, 'stroke-dasharray="5 4"') + line(b.x, b.y, c.x, c.y, rust, 2, 'stroke-dasharray="5 4"') + dot(plot, x2, y2, rust);
    body += text(320, 24, `y = ${f(slope)}x ${intercept < 0 ? '−' : '+'} ${f(Math.abs(intercept))}`, ink, 23) + text(320, 346, `Slope ${f(slope)} · y-intercept ${f(intercept)}`, ink, 19);
    summary = `The line is y = ${f(slope)}x ${intercept < 0 ? 'minus' : 'plus'} ${f(Math.abs(intercept))}. It crosses the y-axis at ${f(intercept)}. For every increase of 1 in x, y changes by ${f(slope)}.`;
    observations = { slope, intercept, rise: y2 - intercept, run: x2, sampleValues: [-2, -1, 0, 1, 2].map((x) => slope * x + intercept) };
    table = { headers: ['x', 'y'], rows: [-2, -1, 0, 1, 2].map((x) => [x, slope * x + intercept]) };
  } else if (kind === 'quadratic') {
    const a = p.a!, h = p.h!, k = p.k!, plot: Plot = { left: 93, top: 52, width: 440, height: 238, xMin: -6, xMax: 6, yMin: -6, yMax: 6 };
    body = axes(plot, { xStep: 2, yStep: 2 }) + curve(plot, (x) => polynomialValue(a, h, k, x)) + dot(plot, h, k, rust);
    const vertex = mapPoint(plot, h, k);
    if (a !== 0) body += line(vertex.x, plot.top, vertex.x, plot.top + plot.height, green, 1, 'stroke-dasharray="4 5"');
    body += text(320, 25, `y = ${f(a)}(x ${h < 0 ? '+' : '−'} ${f(Math.abs(h))})² ${k < 0 ? '−' : '+'} ${f(Math.abs(k))}`, ink, 23)
      + text(320, 346, a === 0 ? `a = 0: the graph is the constant line y = ${f(k)}` : `Vertex (${f(h)}, ${f(k)}) · opens ${a > 0 ? 'up' : 'down'}`, ink, 18);
    summary = a === 0 ? `With a = 0 the expression reduces to y = ${f(k)}, a constant function, not a quadratic. There is no unique vertex.` : `The quadratic has vertex (${f(h)}, ${f(k)}), symmetry line x = ${f(h)}, and opens ${a > 0 ? 'upward' : 'downward'}. A horizontal distance d from the vertex changes y by ${f(a)} times d squared.`;
    observations = { a, h, k, isQuadratic: a === 0 ? 0 : 1, vertexValue: polynomialValue(a, h, k, h), symmetricValues: [polynomialValue(a, h, k, h - 1), polynomialValue(a, h, k, h + 1)] };
    table = { headers: ['x', 'y'], rows: [-2, -1, 0, 1, 2].map((offset) => [h + offset, polynomialValue(a, h, k, h + offset)]) };
  } else throw new Error('Wrong mathematical scene family');
  return completeScene(kind,body,summary,observations,table);
}
