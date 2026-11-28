import test from 'node:test';
import assert from 'node:assert/strict';
import { approximatelyEqual, checkNumericAnswer, evaluateExpression, runMathCheck } from '../../lib/mathematics/evaluate';

test('arithmetic grammar respects mathematical precedence and alternative numeric forms', () => {
  for (const [source, answer] of [['2+3*4', 14], ['(2+3)*4', 20], ['-2^2', -4], ['(-2)^2', 4], ['2^3^2', 512], ['2^-2', 0.25], ['1/2', 0.5], ['1e-3*1000', 1], ['√', null]] as const) {
    if (answer === null) assert.throws(() => evaluateExpression(source));
    else assert.equal(evaluateExpression(source), answer);
  }
  assert.ok(approximatelyEqual(evaluateExpression('sin(pi/6)'), 0.5));
  assert.ok(approximatelyEqual(evaluateExpression('ln(exp(3))'), 3));
  assert.equal(evaluateExpression('3×4 − 2'), 10);
  assert.equal(evaluateExpression('a^2+b^2', { a: 3, b: 4 }), 25);
});

test('real-domain restrictions and non-finite results fail closed', () => {
  for (const source of ['1/0', 'sqrt(-1)', 'ln(0)', 'ln(-3)', '0^0', '0^-1', '(-2)^0.5', 'tan(pi/2)', '1e999', 'exp(1000)']) assert.throws(() => evaluateExpression(source));
});

test('numeric input never executes code or accepts ambiguous notation', () => {
  for (const source of ['process.exit()', 'globalThis', 'constructor(1)', 'toString(1)', '2;3', '2x', '2(3)', '2 3', '1//2', '(2+3', '2+3)', '', ' ', 'a.b', '[1]', '2=2']) assert.throws(() => evaluateExpression(source));
  assert.throws(() => evaluateExpression('('.repeat(70) + '1' + ')'.repeat(70)));
});

test('practice accepts equivalent numeric answers and distinguishes malformed input', () => {
  assert.equal(checkNumericAnswer('2/4', 0.5).correct, true);
  assert.equal(checkNumericAnswer('0.499', 0.5).correct, false);
  assert.equal(checkNumericAnswer('1/0', 0.5).correct, false);
  assert.match(checkNumericAnswer('1/0', 0.5).error!, /zero/);
});

test('sample checks explicitly report failures and do not treat empty samples as proof', () => {
  assert.equal(runMathCheck({ kind: 'numeric', expression: '3^2+4^2', expected: 25 })[0].passed, true);
  assert.equal(runMathCheck({ kind: 'numeric', expression: '3^2+4^2', expected: 24 })[0].passed, false);
  assert.equal(runMathCheck({ kind: 'identity', left: '(x+1)^2', right: 'x^2+2*x+1', samples: [{ x: -3 }, { x: 0 }, { x: 2.5 }] }).every(r => r.passed), true);
  assert.equal(runMathCheck({ kind: 'identity', left: 'x', right: 'x', samples: [] })[0].passed, false);
});

test('number-theory and counting functions independently compute claims', () => {
  assert.equal(evaluateExpression('gcd(48,18)'),6);
  assert.equal(evaluateExpression('lcm(4,6)'),12);
  assert.equal(evaluateExpression('factorcount(36)'),9);
  assert.equal(evaluateExpression('factorcount(13)'),2);
  assert.equal(evaluateExpression('choose(6,2)'),15);
  assert.equal(evaluateExpression('choose(6,0)'),1);
  assert.equal(evaluateExpression('median5(9,1,4,7,3)'),4);
  assert.equal(evaluateExpression('max(2/3,3/4)'),0.75);
  for (const source of ['gcd(0,0)','gcd(1.5,3)','factorcount(0)','choose(4,5)','choose(31,1)','median5(1,2,3)','gcd(3)','gcd(3,4,5)','median5(1,2,3,4,5,6)']) assert.throws(()=>evaluateExpression(source));
});
