import type { SceneKind } from '../specs';
import { ink, muted, blue, rust, green, paper, rule, esc, f, relation, verbalNumber, text, line, rect, circle, path, polygon, validParameters, axes, curve, dot, completeScene, type SceneRendering } from '../shared';
import { binomialPmf, circlePoint, mapPoint, polynomialValue, riemannSums, secantValues, summaryStatistics, triangleValues, type Plot } from '../geometry';

export function renderArithmetic(kind: SceneKind, parameters: Record<string,number>): SceneRendering {
  const p = validParameters(kind, parameters);
  let body = '', summary = '', observations: SceneRendering['observations'] = {}, table: SceneRendering['table'];
  if (kind === 'counters') {
    const count = p.count!, compare = p.compare!;
    const frame = (amount: number, y: number, color: string) => {
      let result = '';
      for (let group = 0; group < 2; group++) for (let i = 0; i < 10; i++) {
        const x = 90 + group * 238 + (i % 5) * 36, cy = y + Math.floor(i / 5) * 36;
        result += rect(x, cy, 36, 36, 'none', rule);
        if (group * 10 + i < amount) result += circle(x + 18, cy + 18, 11, color);
      }
      return result;
    };
    body = text(90, 47, `First collection: ${count}`, blue, 18, 'start') + frame(count, 65, blue)
      + text(90, 205, `Second collection: ${compare}`, rust, 18, 'start') + frame(compare, 224, rust)
      + text(320, 343, `${count} ${count > compare ? '>' : count < compare ? '<' : '='} ${compare}`, ink, 28);
    summary = `First collection: ${count}. Second collection: ${compare}. ${count === compare ? 'The collections have equal numbers.' : `${Math.max(count, compare)} is ${Math.abs(count - compare)} more than ${Math.min(count, compare)}.`} Each frame has ten equal spaces.`;
    observations = { count, compare, difference: count - compare, total: count + compare };
    table = { headers: ['Collection', 'Counters'], rows: [['First', count], ['Second', compare]] };
  } else if (kind === 'base-ten') {
    const value = p.value!, hundreds = Math.floor(value / 100), tens = Math.floor(value / 10) % 10, ones = value % 10;
    const unit = 6.5;
    body = text(142, 42, `${hundreds} hundreds`, blue, 18) + text(366, 42, `${tens} tens`, green, 18) + text(536, 42, `${ones} ones`, rust, 18);
    for (let i = 0; i < hundreds; i++) {
      const x = 33 + i % 3 * 73, y = 70 + Math.floor(i / 3) * 73;
      body += rect(x, y, 10 * unit, 10 * unit, blue, blue, 'fill-opacity="0.1"');
      for (let j = 1; j < 10; j++) body += line(x + j * unit, y, x + j * unit, y + 10 * unit, blue, 0.5) + line(x, y + j * unit, x + 10 * unit, y + j * unit, blue, 0.5);
    }
    for (let i = 0; i < tens; i++) { const x = 294 + i * 14; body += rect(x, 70, unit, 10 * unit, green, green, 'fill-opacity="0.15"'); for (let j = 1; j < 10; j++) body += line(x, 70 + j * unit, x + unit, 70 + j * unit, green, 0.5); }
    for (let i = 0; i < ones; i++) body += rect(511 + i % 3 * 16, 70 + Math.floor(i / 3) * 16, unit, unit, rust, rust, 'fill-opacity="0.18"');
    if (value === 0) body += text(320, 180, 'No blocks: zero', muted, 23);
    body += text(320, 317, `${value} = ${hundreds * 100} + ${tens * 10} + ${ones}`, ink, 25) + text(320, 350, 'Every small square has the same size and value', muted, 16);
    summary = `${value} has ${hundreds} hundreds, ${tens} tens and ${ones} ones. Their place values add to ${hundreds * 100} + ${tens * 10} + ${ones} = ${value}. Every unit square uses the same scale: a hundred contains 100 of them, a ten contains 10, and a one contains 1.`;
    observations = { value, hundreds, tens, ones, reconstructed: hundreds * 100 + tens * 10 + ones, unitPixelArea: unit * unit, tenPixelArea: 10 * unit * unit, hundredPixelArea: 100 * unit * unit };
    table = { headers: ['Place', 'Digit', 'Value'], rows: [['Hundreds', hundreds, hundreds * 100], ['Tens', tens, tens * 10], ['Ones', ones, ones]] };
  } else if (kind === 'array') {
    const rows = p.rows!, columns = p.columns!, cell = Math.min(36, 420 / columns, 238 / rows), width = columns * cell, height = rows * cell, x = 320 - width / 2, y = 182 - height / 2;
    body = text(320, 35, `${columns} columns`, blue, 18) + text(30, 184, `${rows} rows`, green, 16, 'start');
    for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) body += rect(x + c * cell, y + r * cell, cell, cell, blue, paper, 'fill-opacity="0.16" stroke-width="2"');
    body += text(320, 345, `${rows} × ${columns} = ${rows * columns}`, ink, 27);
    summary = `${rows} rows with ${columns} equal units in each row make ${rows * columns} units altogether. Rotating the array exchanges rows and columns without changing its area.`;
    observations = { rows, columns, product: rows * columns, cellSize: cell };
    table = { headers: ['Rows', 'Units per row', 'Total'], rows: [[rows, columns, rows * columns]] };
  } else if (kind === 'number-line') {
    const start = p.start!, change = p.change!, end = start + change, extent = Math.max(6, Math.ceil(Math.max(Math.abs(start), Math.abs(end)) / 2) * 2 + 2), map = (n: number) => 70 + (n + extent) / (2 * extent) * 500;
    const tick = extent <= 8 ? 1 : extent <= 14 ? 2 : 4;
    body = text(320, 45, `${start} ${change < 0 ? '−' : '+'} ${Math.abs(change)} = ${end}`, ink, 26) + line(65, 246, 575, 246, ink, 2);
    for (let n = -Math.floor(extent / tick) * tick; n <= extent; n += tick) body += line(map(n), 240, map(n), 253, ink, 1) + text(map(n), 277, n, muted, 14);
    const sx = map(start), ex = map(end);
    if (change !== 0) {
      body += path(`M${f(sx)},232 Q${f((sx + ex) / 2)},95 ${f(ex)},232`, blue, 3);
      body += polygon(change > 0 ? [[ex, 232], [ex - 12, 224], [ex - 4, 214]] : [[ex, 232], [ex + 12, 224], [ex + 4, 214]], blue, blue);
      body += text((sx + ex) / 2, 143, `${change > 0 ? '+' : ''}${change}`, blue, 22);
    } else body += text(sx, 180, 'No movement', blue, 18);
    body += circle(sx, 246, 6, blue) + circle(ex, 246, 5, rust) + text(175, 332, `Start: ${start}`, blue, 18) + text(465, 332, `Finish: ${end}`, rust, 18);
    summary = `Start at ${start}. Move ${Math.abs(change)} units ${change < 0 ? 'left' : change > 0 ? 'right' : 'without changing position'}. Finish at ${end}.`;
    observations = { start, change, end, startX: sx, endX: ex };
    table = { headers: ['Start', 'Change', 'Finish'], rows: [[start, change, end]] };
  } else if (kind === 'fraction-bars') {
    const numerator = p.numerator!, denominator = p.denominator!, scale = p.scale!;
    const bar = (parts: number, shaded: number, y: number, color: string) => {
      let result = rect(80, y, 480 * shaded / parts, 54, color, 'none', 'fill-opacity="0.22"');
      result += rect(80, y, 480, 54, 'none', ink);
      for (let i = 1; i < parts; i++) result += line(80 + i * 480 / parts, y, 80 + i * 480 / parts, y + 54, ink, parts > 24 ? 0.5 : 1);
      return result;
    };
    body = text(80, 53, `${numerator} of ${denominator} equal parts`, blue, 19, 'start') + bar(denominator, numerator, 74, blue)
      + text(80, 203, `Split each part into ${scale}`, rust, 19, 'start') + bar(denominator * scale, numerator * scale, 224, rust)
      + text(320, 342, `${numerator}/${denominator} = ${numerator * scale}/${denominator * scale}`, ink, 28);
    summary = `The same whole is shaded by ${numerator}/${denominator}. Splitting every part into ${scale} equal pieces gives ${numerator * scale}/${denominator * scale}. The shaded fraction stays ${verbalNumber(numerator / denominator)}.`;
    observations = { numerator, denominator, scale, scaledNumerator: numerator * scale, scaledDenominator: denominator * scale, value: numerator / denominator, shadedWidth: 480 * numerator / denominator };
    table = { headers: ['Partition', 'Shaded parts', 'Total equal parts'], rows: [['Original', numerator, denominator], ['Subdivided', numerator * scale, denominator * scale]] };
  } else if (kind === 'ratio') {
    const a = p.a!, b = p.b!, scale = p.scale!, unit = 430 / (Math.max(a, b) * scale);
    body = text(320, 36, `${a} : ${b} = ${a * scale} : ${b * scale}`, ink, 26);
    for (const [y, amount, color, label] of [[80, a, blue, 'A'], [136, b, rust, 'B'], [231, a * scale, blue, 'A'], [287, b * scale, rust, 'B']] as [number, number, string, string][]) {
      body += text(58, y + 25, label, color, 20) + rect(87, y, amount * unit, 36, color, color, 'fill-opacity="0.18"') + text(99 + amount * unit, y + 25, amount, color, 18, 'start');
    }
    body += text(320, 207, `Multiply both quantities by ${scale}`, muted, 17) + text(320, 361, `A ÷ B ${relation(a / b)} ${f(a / b)}`, ink, 20);
    summary = `The ratio ${a}:${b} becomes ${a * scale}:${b * scale} by multiplying both quantities by ${scale}. The quotient A divided by B stays ${verbalNumber(a / b)}. All four bars share one unit scale. The ≈ symbol marks a rounded quotient.`;
    observations = { a, b, scale, scaledA: a * scale, scaledB: b * scale, quotient: a / b };
    table = { headers: ['Quantity', 'Original', 'Scaled'], rows: [['A', a, a * scale], ['B', b, b * scale]] };
  } else throw new Error('Wrong mathematical scene family');
  return completeScene(kind,body,summary,observations,table);
}
