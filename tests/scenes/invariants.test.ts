import assert from 'node:assert/strict';
import test from 'node:test';
import { renderScene } from '../../lib/scenes/render';
import { loadSceneRenderer } from '../../lib/scenes/client';
import { parameterSpecs, sceneKinds, type SceneKind } from '../../lib/scenes/specs';
import { binomialPmf, circlePoint, riemannSums, secantValues, summaryStatistics, triangleValues } from '../../lib/scenes/geometry';

const near = (actual: number, expected: number, tolerance = 1e-9) => assert(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)), `${actual} differs from ${expected}`);
const defaults = (kind: SceneKind) => Object.fromEntries(Object.entries(parameterSpecs[kind]).map(([key, value]) => [key, value.initial]));

test('all 16 models render semantic static SVG, explanatory text, tables and finite observations at bounds', () => {
  for (const kind of sceneKinds) {
    const cases = [defaults(kind)];
    for (const [key, bounds] of Object.entries(parameterSpecs[kind])) {
      for (const value of [bounds.min, bounds.max]) {
        const input = { ...defaults(kind), [key]: value };
        if (kind === 'fraction-bars' && input.numerator! > input.denominator!) input.numerator = input.denominator!;
        cases.push(input);
      }
    }
    for (const input of cases) {
      const result = renderScene(kind, input);
      assert.match(result.svg, /viewBox="0 0 640 380"/);
      assert.match(result.svg, /<title>/); assert.match(result.svg, /<desc>/);
      assert.match(result.svg, /role="img"/); assert(result.summary.length > 30);
      assert(!/NaN|Infinity|undefined/.test(result.svg), `${kind} produced invalid coordinates`);
      assert(result.table && result.table.rows.length > 0, `${kind} needs a nonvisual numeric representation`);
      for (const value of Object.values(result.observations)) for (const n of Array.isArray(value) ? value : [value]) assert(Number.isFinite(n), `${kind}: non-finite observable`);
    }
  }
});

test('arithmetic models preserve the represented quantity and signed direction', () => {
  for (let value = 0; value <= 999; value++) {
    const data = renderScene('base-ten', { value }).observations;
    assert.equal(data.reconstructed, value); assert.equal(data.ones, value % 10);
    near((data.hundredPixelArea as number) / (data.unitPixelArea as number), 100);
    near((data.tenPixelArea as number) / (data.unitPixelArea as number), 10);
  }
  for (let rows = 1; rows <= 12; rows++) for (let columns = 1; columns <= 12; columns++) assert.equal(renderScene('array', { rows, columns }).observations.product, rows * columns);
  for (let start = -10; start <= 10; start++) for (let change = -10; change <= 10; change++) {
    const data = renderScene('number-line', { start, change }).observations;
    assert.equal(data.end, start + change);
    near(Math.sign((data.endX as number) - (data.startX as number)), Math.sign(change));
  }
});

test('fraction partitions and ratio scaling do not change their quotients', () => {
  for (let denominator = 1; denominator <= 12; denominator++) for (let numerator = 0; numerator <= denominator; numerator++) for (let scale = 1; scale <= 6; scale++) {
    const data = renderScene('fraction-bars', { numerator, denominator, scale }).observations;
    near((data.scaledNumerator as number) / (data.scaledDenominator as number), numerator / denominator);
    near(data.shadedWidth as number, 480 * numerator / denominator);
  }
  for (let a = 1; a <= 10; a++) for (let b = 1; b <= 10; b++) for (let scale = 1; scale <= 10; scale++) {
    const data = renderScene('ratio', { a, b, scale }).observations;
    near((data.scaledA as number) / (data.scaledB as number), a / b);
  }
});

test('equations substitute back exactly and quadratic degeneracy is explicit', () => {
  for (let coefficient = 1; coefficient <= 8; coefficient++) for (const constant of [-10, -1, 0, 3, 10]) for (const target of [-20, -1, 0, 11, 30]) {
    const result = renderScene('balance', { coefficient, constant, target }); near(result.observations.substituted as number, target);
  }
  for (const a of [-3, -1, 0, 1, 3]) for (const h of [-4, 0, 4]) for (const k of [-4, 0, 4]) {
    const result = renderScene('quadratic', { a, h, k }); near(result.observations.vertexValue as number, k);
    const values = result.observations.symmetricValues as number[]; near(values[0]!, values[1]!);
    if (a === 0) assert.match(result.summary, /not a quadratic/);
  }
  for (const slope of [-3, -0.5, 0, 0.25, 3]) for (const intercept of [-5, 0, 5]) {
    const result = renderScene('coordinate-line', { slope, intercept }); near((result.observations.rise as number) / (result.observations.run as number), slope);
  }
});

test('geometric diagrams preserve Euclidean metrics at every allowed leg combination and circle degree', () => {
  for (let a = 1; a <= 8; a += 0.25) for (let b = 1; b <= 8; b += 0.25) {
    const result = renderScene('right-triangle', { a, b }), values = triangleValues(a, b);
    near(values.c ** 2, a ** 2 + b ** 2);
    near((result.observations.horizontalPixels as number) / (result.observations.verticalPixels as number), a / b);
    assert.equal(result.observations.rightAngleDotProduct, 0);
  }
  for (let angle = 0; angle <= 360; angle++) {
    const point = circlePoint(angle); near(point.x ** 2 + point.y ** 2, 1);
    const result = renderScene('unit-circle', { angle }); near(result.observations.radiusSquared as number, 1);
  }
  near(circlePoint(0).x, 1); near(circlePoint(90).y, 1); near(circlePoint(180).x, -1); near(circlePoint(270).y, -1);
});

test('probability mass and expected value agree independently including p=0 and p=1', () => {
  for (let n = 1; n <= 12; n++) for (let i = 0; i <= 20; i++) {
    const p = i / 20, probabilities = binomialPmf(n, p);
    assert(probabilities.every((v) => v >= 0 && v <= 1));
    near(probabilities.reduce((a, b) => a + b, 0), 1);
    near(probabilities.reduce((sum, probability, k) => sum + k * probability, 0), n * p);
    if (p === 0) assert.equal(probabilities[0], 1);
    if (p === 1) assert.equal(probabilities[n], 1);
  }
});

test('mean, median and interest use correct independent definitions', () => {
  assert.deepEqual(summaryStatistics([20, 0, 1, 2, 2]), { mean: 5, median: 2, sum: 25, min: 0, max: 20, ordered: [0, 1, 2, 2, 20] });
  for (const principal of [100, 1000, 10000]) for (const rate of [0, 0.25, 5, 20]) for (const years of [1, 10, 30]) {
    let independent = principal; for (let i = 0; i < years; i++) independent += independent * rate / 100;
    const result = renderScene('compound-interest', { principal, rate, years }); near(result.observations.amount as number, independent);
    assert((result.observations.amount as number) >= principal);
  }
});

test('secants converge to the derivative and Riemann sums bound the integral', () => {
  for (let x = -3; x <= 3; x += 0.25) for (const h of [0.02, 0.1, 0.5, 1, 2]) {
    const values = secantValues(x, h); near(values.secantSlope, (((x + h) ** 2) - x ** 2) / h); near(values.tangentSlope, 2 * x); near(values.secantSlope - values.tangentSlope, h);
  }
  for (let n = 1; n <= 60; n++) for (const b of [0.5, 1, 2, 3, 4]) {
    const sums = riemannSums(n, b);
    assert(sums.left <= sums.exact + 1e-10); assert(sums.right >= sums.exact - 1e-10);
    near(sums.left, b ** 3 * (n - 1) * n * (2 * n - 1) / (6 * n ** 3));
    near(sums.right, b ** 3 * n * (n + 1) * (2 * n + 1) / (6 * n ** 3));
    near(sums.right - sums.left, b ** 3 / n);
    if (n < 60) assert(riemannSums(n + 1, b).right - riemannSums(n + 1, b).left < sums.right - sums.left);
  }
});

test('invalid mathematical states and parameter injection are rejected', () => {
  assert.throws(() => renderScene('fraction-bars', { numerator: 1, denominator: 0, scale: 1 }));
  assert.throws(() => renderScene('fraction-bars', { numerator: 2, denominator: 1, scale: 1 }));
  assert.throws(() => renderScene('unit-circle', { angle: Number.NaN }));
  assert.throws(() => renderScene('array', { rows: 1.5, columns: 2 }));
  assert.throws(() => renderScene('derivative', { x: 1, h: 0 }));
  assert.throws(() => renderScene('distribution', { trials: 4, probability: 1.1 }));
  assert.throws(() => renderScene('balance', { ...defaults('balance'), dangerous: 1 }));
  assert.throws(() => renderScene('balance', { ...defaults('balance'), constructor: 1 }));
});

test('lazy client rendering and server fallback agree for every model', async () => {
  for (const kind of sceneKinds) {
    const client = await loadSceneRenderer(kind);
    assert.deepEqual(client(defaults(kind)), renderScene(kind, defaults(kind)));
  }
});
