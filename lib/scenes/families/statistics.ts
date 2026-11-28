import type { SceneKind } from '../specs';
import { ink, muted, blue, rust, green, paper, rule, esc, f, isRounded, displayNumber, text, line, rect, circle, path, polygon, validParameters, axes, curve, dot, completeScene, type SceneRendering } from '../shared';
import { binomialPmf, circlePoint, mapPoint, polynomialValue, riemannSums, secantValues, summaryStatistics, triangleValues, type Plot } from '../geometry';

export function renderStatistics(kind: SceneKind, parameters: Record<string,number>): SceneRendering {
  const p = validParameters(kind, parameters);
  let body = '', summary = '', observations: SceneRendering['observations'] = {}, table: SceneRendering['table'];
  if (kind === 'distribution') {
    const trials = p.trials!, probability = p.probability!, probabilities = binomialPmf(trials, probability), max = Math.max(...probabilities), plot: Plot = { left: 79, top: 67, width: 494, height: 228, xMin: -0.5, xMax: trials + 0.5, yMin: 0, yMax: Math.min(1.1, max * 1.2) };
    body = text(320, 29, `${trials} independent trials · p = ${f(probability, 2)}`, ink, 23) + axes(plot, { xStep: trials > 8 ? 2 : 1, yStep: plot.yMax > 0.8 ? 0.25 : 0.1, xLabel: 'Successes k', yLabel: 'Probability' });
    const barWidth = plot.width / (trials + 1) * 0.7;
    probabilities.forEach((value, k) => { const a = mapPoint(plot, k, value); body += rect(a.x - barWidth / 2, a.y, barWidth, plot.top + plot.height - a.y, blue, blue, 'fill-opacity="0.25"'); });
    body += text(320, 352, `Expected successes: np = ${f(trials * probability)}`, ink, 19);
    summary = `This binomial distribution gives the probabilities of 0 through ${trials} successes in ${trials} independent trials, each with success probability ${f(probability)}. The bars sum to 1; the expected number of successes is ${f(trials * probability)}. Table values marked ≈ are rounded; a tiny positive probability may appear as ≈ 0, which does not mean impossible.`;
    observations = { trials, probability, probabilities, sum: probabilities.reduce((a, b) => a + b, 0), expected: trials * probability, weightedMean: probabilities.reduce((sum, chance, k) => sum + k * chance, 0) };
    table = { headers: ['Successes', 'Probability (≈ marks rounding)'], rows: probabilities.map((value, k) => [k, displayNumber(value, 5)]) };
  } else if (kind === 'statistics') {
    const values = [1, 2, 3, 4, 5].map((i) => p[`value${i}`]!), stats = summaryStatistics(values), map = (n: number) => 70 + n / 20 * 500;
    body = text(320, 34, `Mean ${f(stats.mean)} · median ${f(stats.median)}`, ink, 24) + line(70, 257, 570, 257, ink, 2);
    for (let v = 0; v <= 20; v += 2) body += line(map(v), 251, map(v), 263, ink, 1) + text(map(v), 285, v, muted, 15);
    const stacked = new Map<number, number>();
    values.forEach((value) => { const level = stacked.get(value) ?? 0; stacked.set(value, level + 1); const y = 229 - level * 28; body += circle(map(value), y, 10, blue); });
    body += text(320, 69, 'Each dot is one observation', muted, 16);
    body += line(map(stats.mean), 93, map(stats.mean), 257, rust, 2, 'stroke-dasharray="5 5"') + polygon([[map(stats.mean) - 8, 304], [map(stats.mean) + 8, 304], [map(stats.mean), 291]], rust, rust);
    body += text(320, 333, `Sorted: ${stats.ordered.join(', ')}`, ink, 18) + text(320, 359, `Sum ${stats.sum} ÷ 5 = ${f(stats.mean)}`, muted, 17);
    summary = `The five values are ${values.join(', ')}. Their sum is ${stats.sum}, so the mean is ${f(stats.mean)}. In sorted order, the middle observation is ${stats.median}, the median. The dashed line marks the mean.`;
    observations = { values, ...stats };
    table = { headers: ['Observation', 'Value'], rows: values.map((value, i) => [i + 1, value]) };
  } else if (kind === 'compound-interest') {
    const principal = p.principal!, rate = p.rate!, years = p.years!, multiplier = 1 + rate / 100, amount = principal * multiplier ** years, simpleAmount = principal * (1 + rate / 100 * years), plot: Plot = { left: 90, top: 72, width: 480, height: 217, xMin: 0, xMax: years, yMin: 0, yMax: amount * 1.1 };
    const yStep = 10 ** Math.floor(Math.log10(plot.yMax)) * (plot.yMax / 10 ** Math.floor(Math.log10(plot.yMax)) > 5 ? 2 : 1);
    body = text(320, 29, `Annual compounding at ${f(rate)}%`, ink, 23) + axes(plot, { xStep: Math.max(1, Math.ceil(years / 5)), yStep, xLabel: 'Years', yLabel: 'Amount ($)' });
    body += curve(plot, (x) => principal * multiplier ** x, blue, 3) + curve(plot, (x) => principal * (1 + rate / 100 * x), rust, 2, 'stroke-dasharray="6 5"');
    for (let year = 0; year <= years; year++) body += dot(plot, year, principal * multiplier ** year, blue, years > 15 ? 3 : 4);
    const dollars = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const money = (value: number) => `${isRounded(value, 2) ? '≈ ' : ''}$${dollars.format(value)}`;
    body += text(320, 353, `$${f(principal, 0)} becomes ${money(amount)}`, ink, 21);
    summary = `$${dollars.format(principal)} grows to ${isRounded(amount, 2) ? 'approximately ' : ''}$${dollars.format(amount)} after ${years} years at ${f(rate)} percent compounded annually, with no additional deposits. Dots are annual balances; the connecting curve guides the eye. The dashed comparison is simple interest, ${money(simpleAmount)}. Values are rounded to the nearest cent only for display; ≈ marks a rounded amount. This model excludes fees, tax and inflation.`;
    observations = { principal, rate, years, amount, simpleAmount, interest: amount - principal, annualValues: Array.from({ length: years + 1 }, (_, year) => principal * multiplier ** year) };
    table = { headers: ['Year', 'Balance (nearest cent)'], rows: Array.from({ length: years + 1 }, (_, year) => [year, money(principal * multiplier ** year)]) };
  } else throw new Error('Wrong mathematical scene family');
  return completeScene(kind,body,summary,observations,table);
}
