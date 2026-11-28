/** A deliberately small numerical grammar. No eval, Function, property access or code execution. */
export type Bindings = Readonly<Record<string, number>>;
export type MathCheck =
  | { kind: 'numeric'; expression: string; expected: number; tolerance?: number }
  | { kind: 'identity'; left: string; right: string; samples: Bindings[]; tolerance?: number };
export type CheckResult = { passed: boolean; label: string; actual?: number; expected?: number; reason?: string };

const functions: Record<string, (n: number) => number> = {
  sqrt: n => { if (n < 0) throw new Error('A real square root requires a non-negative input.'); return Math.sqrt(n); },
  abs: Math.abs,
  sin: Math.sin,
  cos: Math.cos,
  tan: n => { if (Math.abs(Math.cos(n)) < 1e-12) throw new Error('Tangent is undefined at this angle.'); return Math.tan(n); },
  ln: n => { if (n <= 0) throw new Error('A real logarithm requires a positive input.'); return Math.log(n); },
  log10: n => { if (n <= 0) throw new Error('A real logarithm requires a positive input.'); return Math.log10(n); },
  exp: Math.exp,
  floor: Math.floor,
  ceil: Math.ceil,
  factorcount: n => {
    if (!Number.isSafeInteger(n) || n < 1 || n > 10000000) throw new Error('Factor counts require a positive integer at most 10000000.');
    let count = 0;
    for (let d = 1; d * d <= n; d++) if (n % d === 0) count += d * d === n ? 1 : 2;
    return count;
  },
};

function gcd(a: number, b: number): number {
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || Math.abs(a) > 1e9 || Math.abs(b) > 1e9) throw new Error('GCD arguments must be integers of magnitude at most one billion.');
  a = Math.abs(a); b = Math.abs(b);
  if (!a && !b) throw new Error('GCD(0,0) is not used by this grammar.');
  while (b) [a,b] = [b,a % b];
  return a;
}
const binaryFunctions: Record<string, (a: number,b: number) => number> = {
  gcd,
  lcm: (a,b) => Math.abs((a / gcd(a,b)) * b),
  min: Math.min,
  max: Math.max,
  choose: (n,k) => {
    if (!Number.isInteger(n) || !Number.isInteger(k) || n < 0 || n > 30 || k < 0 || k > n) throw new Error('Choose requires integers 0 ≤ k ≤ n ≤ 30.');
    k = Math.min(k,n-k); let result = 1;
    for (let i=1;i<=k;i++) result = result*(n-i+1)/i;
    return Math.round(result);
  },
};

function finite(n: number): number {
  if (!Number.isFinite(n)) throw new Error('The expression is outside the supported finite real domain.');
  return n;
}

/** Angles use radians. Powers are right associative, and -2^2 means -(2^2). */
export function evaluateExpression(expression: string, bindings: Bindings = {}): number {
  if (expression.length === 0 || expression.length > 600) throw new Error('Use an expression between 1 and 600 characters.');
  const source = expression.replaceAll('−', '-').replaceAll('×', '*').replaceAll('÷', '/').replaceAll('π', 'pi');
  const tokens: string[] = [];
  let consumed = 0;
  const pattern = /\s*(?:(\d+(?:\.\d*)?(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)|([A-Za-z][A-Za-z0-9_]*)|([+\-*/^(),]))/y;
  while (consumed < source.length) {
    if (!source.slice(consumed).trim()) break;
    pattern.lastIndex = consumed;
    const match = pattern.exec(source);
    if (!match) throw new Error('Use numbers, arithmetic signs, parentheses and supported mathematical functions.');
    tokens.push(match[1] ?? match[2] ?? match[3]);
    consumed = pattern.lastIndex;
    if (tokens.length > 256) throw new Error('This expression has too many terms.');
  }
  if (!tokens.length) throw new Error('Enter a number or expression.');
  let position = 0;
  let depth = 0;
  const peek = () => tokens[position];
  const take = () => tokens[position++];
  function sum(): number {
    let value = product();
    while (peek() === '+' || peek() === '-') {
      const operation = take();
      const right = product();
      value = finite(operation === '+' ? value + right : value - right);
    }
    return value;
  }
  function product(): number {
    let value = unary();
    while (peek() === '*' || peek() === '/') {
      const operation = take();
      const right = unary();
      if (operation === '/' && right === 0) throw new Error('Division by zero is undefined.');
      value = finite(operation === '*' ? value * right : value / right);
    }
    return value;
  }
  function unary(): number {
    if (++depth > 64) throw new Error('The expression is nested too deeply.');
    let value: number;
    if (peek() === '+') { take(); value = unary(); }
    else if (peek() === '-') { take(); value = -unary(); }
    else value = power();
    depth--;
    return finite(value);
  }
  function power(): number {
    const value = primary();
    if (peek() !== '^') return value;
    take();
    const exponent = unary();
    if (value === 0 && exponent <= 0) throw new Error('Zero cannot have a zero or negative exponent here.');
    if (value < 0 && !Number.isInteger(exponent)) throw new Error('Use an explicit real root instead of a fractional power of a negative number.');
    return finite(value ** exponent);
  }
  function primary(): number {
    const token = take();
    if (token === undefined) throw new Error('The expression is incomplete.');
    if (token === '(') {
      const value = sum();
      if (take() !== ')') throw new Error('Close each opening parenthesis.');
      return value;
    }
    if (/^(?:\d|\.)/.test(token)) return finite(Number(token));
    if (Object.prototype.hasOwnProperty.call(functions, token)) {
      if (take() !== '(') throw new Error(`Write ${token}(number).`);
      const argument = sum();
      if (take() !== ')') throw new Error('Close each opening parenthesis.');
      return finite(functions[token](argument));
    }
    if (Object.prototype.hasOwnProperty.call(binaryFunctions, token)) {
      if (take() !== '(') throw new Error(`Write ${token}(first,second).`);
      const first = sum();
      if (take() !== ',') throw new Error('This function requires two arguments separated by a comma.');
      const second = sum();
      if (take() !== ')') throw new Error('Close each opening parenthesis.');
      return finite(binaryFunctions[token](first,second));
    }
    if (token === 'median5') {
      if (take() !== '(') throw new Error('Write median5(a,b,c,d,e).');
      const values = [sum()];
      for (let i=1;i<5;i++) {
        if (take() !== ',') throw new Error('median5 requires five values.');
        values.push(sum());
      }
      if (take() !== ')') throw new Error('median5 requires exactly five values.');
      return values.sort((a,b)=>a-b)[2];
    }
    if (token === 'pi') return Math.PI;
    if (token === 'e') return Math.E;
    if (Object.prototype.hasOwnProperty.call(bindings, token)) return finite(bindings[token]);
    throw new Error(`Unknown mathematical value: ${token}.`);
  }
  const result = finite(sum());
  if (position !== tokens.length) throw new Error('Separate numbers and terms with an arithmetic sign.');
  return result;
}

export function approximatelyEqual(actual: number, expected: number, tolerance = 1e-9): boolean {
  return Number.isFinite(actual) && Number.isFinite(expected) && Number.isFinite(tolerance) && tolerance >= 0
    && Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected));
}

export function runMathCheck(check: MathCheck): CheckResult[] {
  if (check.kind === 'numeric') {
    try {
      const actual = evaluateExpression(check.expression);
      return [{ passed: approximatelyEqual(actual, check.expected, check.tolerance), label: check.expression, actual, expected: check.expected }];
    } catch (error) {
      return [{ passed: false, label: check.expression, reason: error instanceof Error ? error.message : 'Invalid expression.' }];
    }
  }
  if (!check.samples.length) return [{ passed: false, label: `${check.left} = ${check.right}`, reason: 'An identity check needs at least one sample; samples are evidence, not proof.' }];
  return check.samples.map(bindings => {
    const label = `${check.left} = ${check.right} at ${JSON.stringify(bindings)}`;
    try {
      const actual = evaluateExpression(check.left, bindings);
      const expected = evaluateExpression(check.right, bindings);
      return { passed: approximatelyEqual(actual, expected, check.tolerance), label, actual, expected };
    } catch (error) {
      return { passed: false, label, reason: error instanceof Error ? error.message : 'Invalid expression.' };
    }
  });
}

/** Flexible numeric entry: 0.5 and 1/2 receive the same credit. This does not assess written reasoning. */
export function checkNumericAnswer(input: string, expected: number, tolerance = 1e-8): { correct: boolean; value?: number; error?: string } {
  try {
    const value = evaluateExpression(input);
    return { correct: approximatelyEqual(value, expected, tolerance), value };
  } catch (error) {
    return { correct: false, error: error instanceof Error ? error.message : 'Enter a number or arithmetic expression.' };
  }
}
