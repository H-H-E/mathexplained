import type { SceneKind } from '../specs';
import { ink, muted, blue, rust, green, paper, rule, esc, f, relation, displayNumber, verbalNumber, text, line, rect, circle, path, polygon, validParameters, axes, curve, dot, completeScene, type SceneRendering } from '../shared';
import { binomialPmf, circlePoint, mapPoint, polynomialValue, riemannSums, secantValues, summaryStatistics, triangleValues, type Plot } from '../geometry';

export function renderGeometry(kind: SceneKind, parameters: Record<string,number>): SceneRendering {
  const p = validParameters(kind, parameters);
  let body = '', summary = '', observations: SceneRendering['observations'] = {}, table: SceneRendering['table'];
  if (kind === 'right-triangle') {
    const values = triangleValues(p.a!, p.b!), { a, b, c, squareA, squareB, squareC } = values, scale = 220 / Math.max(a, b), x = 90, y = 283;
    body = polygon([[x, y], [x + a * scale, y], [x, y - b * scale]], blue, ink, 'fill-opacity="0.07" stroke-width="2"')
      + path(`M${x + 15},${y} L${x + 15},${y - 15} L${x},${y - 15}`, ink, 1.5)
      + text(x + a * scale / 2, y + 30, `a = ${f(a)}`, blue, 18)
      + text(x - 14, y - b * scale / 2, `b = ${f(b)}`, green, 17, 'end')
      + text(x + a * scale / 2 + 26, y - b * scale / 2 - 17, `c ${relation(c)} ${f(c)}`, rust, 17, 'start');
    const areaUnit = 108 / c, ax = 426, ay = 80;
    body += rect(ax, ay, a * areaUnit, a * areaUnit, blue, blue, 'fill-opacity="0.16"') + text(ax, ay - 12, `a² = ${f(squareA, 4)}`, blue, 16, 'start');
    body += rect(ax, 232, b * areaUnit, b * areaUnit, green, green, 'fill-opacity="0.15"') + text(ax, 219, `b² = ${f(squareB, 4)}`, green, 16, 'start');
    body += text(320, 30, 'A right angle connects lengths to area', ink, 21) + text(320, 361, `${f(squareA, 4)} + ${f(squareB, 4)} = ${f(squareC, 4)} = c²`, ink, 22);
    summary = `The perpendicular legs measure ${f(a)} and ${f(b)}. The hypotenuse is the square root of ${f(squareA, 4)} + ${f(squareB, 4)}, giving ${verbalNumber(c)}. The triangle uses one scale for both legs; the two comparison squares also share a common scale. The ≈ symbol marks rounded values.`;
    observations = { ...values, horizontalPixels: a * scale, verticalPixels: b * scale, rightAngleDotProduct: 0 };
    table = { headers: ['Side', 'Length', 'Square area'], rows: [['a', a, squareA], ['b', b, squareB], ['c', displayNumber(c), squareC]] };
  } else if (kind === 'unit-circle') {
    const angle = p.angle!, point = circlePoint(angle), cx = 185, cy = 192, r = 130, px = cx + r * point.x, py = cy - r * point.y;
    // Cardinal coordinates are exact; suppress only their known trigonometric round-off.
    const shownX = angle % 90 === 0 ? [1, 0, -1, 0, 1][angle / 90]! : point.x;
    const shownY = angle % 90 === 0 ? [0, 1, 0, -1, 0][angle / 90]! : point.y;
    body = line(35, cy, 335, cy, rule, 1) + line(cx, 42, cx, 342, rule, 1) + circle(cx, cy, r, 'none', `stroke="${ink}" stroke-width="1.5"`)
      + line(cx, cy, px, py, blue, 3) + line(cx, cy, px, cy, green, 4) + line(px, cy, px, py, rust, 3, 'stroke-dasharray="5 4"') + circle(px, py, 6, blue)
      + text(185, 26, `θ = ${angle}°`, ink, 24) + text(185, 360, 'Radius = 1', muted, 17)
      + text(407, 68, `cos θ ${relation(shownX)} ${f(shownX)}`, green, 21, 'start') + text(407, 103, `sin θ ${relation(shownY)} ${f(shownY)}`, rust, 21, 'start');
    const plot: Plot = { left: 379, top: 159, width: 220, height: 144, xMin: 0, xMax: 360, yMin: -1.1, yMax: 1.1 };
    body += axes(plot, { xStep: 180, yStep: 1 }) + curve(plot, (x) => Math.sin(x * Math.PI / 180), rust, 2.5) + dot(plot, angle, point.y, blue)
      + text(490, 354, 'Sine records vertical position', muted, 15);
    summary = `At ${angle} degrees, the horizontal coordinate is ${verbalNumber(shownX)} and the vertical coordinate is ${verbalNumber(shownY)}. Horizontal position is cosine; vertical position is sine. Cosine squared plus sine squared equals 1. The dot on the sine graph has the same vertical value. The ≈ symbol marks rounded values.`;
    observations = { angle, radians: point.radians, cosine: point.x, sine: point.y, radiusSquared: point.x ** 2 + point.y ** 2, pixelX: px, pixelY: py };
    table = { headers: ['Angle (degrees)', 'Cosine', 'Sine'], rows: [[angle, displayNumber(shownX), displayNumber(shownY)]] };
  } else throw new Error('Wrong mathematical scene family');
  return completeScene(kind,body,summary,observations,table);
}
