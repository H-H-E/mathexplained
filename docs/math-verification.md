# Mathematical verification

The first collection contains 38 original instructional units, 76 worked examples and 114 automatically checked practice items. It represents 35 distinct Curriculum Atlas source concepts across all 16 implemented scene families. A represented concept is not a claim that every subskill in that concept has been taught: the source's fraction-operations concept, for example, is currently represented by an addition unit. Every grade from Kindergarten through Grade 12 has at least one entry point, but missing concepts and course pathways remain visible in the manifest.

## Evidence and limits

`content/reports/math-validation.json` records the TypeScript checks of each worked example and practice item. The first collection passes 371 checks: numeric computations and sampled identities, links between calculated values and graded answers, and unique practice IDs. Lesson schema validation separately checks scene parameters and their permitted domains. Model-supplied validation status is ignored when running this validator.

`content/reports/symbolic-validation.json` is produced independently with SymPy 1.14.0. Its first run contains 219 numeric/sample checks and 35 symbolic checks, all passing. The file records each input lesson's SHA-256 so changed content can be distinguished from the audited version. The symbolic checks cover the difference-quotient identity with nonzero separation, both one-sided derivative limits for x², an antiderivative, the definite integral, the right-Riemann closed form and its limit, the circle identity, and binomial normalization and expectation for trial counts 1 through 12.

These checks establish the listed computations and symbolic identities. They do not formally certify every sentence, every instructional decision, or every proof in arbitrary generated content. Numerical samples never constitute a general proof. The pipeline still requires editorial review before publishing newly generated lessons; a model declaring its own output correct is not a publishing gate.

## Safe numeric grammar

The shared evaluator in `lib/mathematics/evaluate.ts` parses an allowlisted arithmetic grammar. It does not call `eval`, `Function`, or a symbolic string evaluator. It supports numbers, parentheses, `+ - * / ^`, constants `pi` and `e`, and a small allowlist of mathematical functions. Powers associate to the right, and `-2^2` means `-(2^2)`.

Real-domain checks reject division by zero, nonpositive logarithm inputs, negative square-root inputs, unsupported fractional powers of negative numbers, invalid tangent inputs, and non-finite results. Input length, token count, and nesting depth are bounded. Number-theory and combinatorics functions bound integer arguments before computing. The independent Python checker also parses an allowlisted AST instead of evaluating strings as Python code.

Supported functions are `sqrt`, `abs`, `sin`, `cos`, `tan`, `ln`, `log10`, `exp`, `floor`, `ceil`, `factorcount`, `gcd`, `lcm`, `choose`, `min`, `max` and `median5`. Trigonometric functions take radians. The unit-circle control labels angles in degrees and explicitly converts to radians for numerical calculations.

## Practice grading

Practice accepts equivalent numeric forms such as `0.5`, `1/2` and `2/4`. It distinguishes a parse/domain error from a valid but incorrect number. The tolerance is a relative tolerance scaled by `max(1, |expected|)`; authored practice uses `1e-8`, and all values are kept at full precision until display. Learners are told when an exact expression such as `sqrt(50)` is useful. Money examples in the initial collection have exact cent-valued answers and do not depend on an unstated rounding convention.

Checking the final numerical value does not assess a written justification, diagnose a conceptual gap, or prove mastery. No missing attempt is interpreted as weakness. The hints and explanations describe the method but do not pretend to infer why a learner submitted a particular wrong answer.

## Scene correspondence

The fraction instrument is a part-whole model with numerator no greater than denominator; it does not claim to render improper fractions. Counter collections are limited to 20. The base-ten instrument stops at 999. The ratio instrument holds both quantities positive. The balance instrument uses a nonzero coefficient. The quadratic instrument explicitly identifies the zero-coefficient case as a constant function rather than a parabola.

The triangle's legs are perpendicular and use the same scale. Its area-comparison squares share their own consistent scale. The unit circle stays on radius one. Binomial scenes assume a fixed number of independent trials with constant success probability, including well-defined endpoint cases at probabilities zero and one. The compound-interest scene assumes an unchanged annual rate, whole annual periods, and no deposits, withdrawals, fees or taxes; interpolation between annual balances is identified as a visual guide.

The derivative instrument uses x² and strictly positive nonzero h, so its interactive approach is from the right. The lessons explicitly discuss and independently verify the corresponding left-hand calculation. The exact tangent comes from the symbolic derivative, not a finite difference presented as exact.

The integral instrument is restricted to x² on a positive interval [0,b]. It shows both left- and right-endpoint sums, which bound the exact integral because x² is increasing there. The lessons do not generalize those bound directions to arbitrary functions.

## Display precision

Display rounding is tested separately from the underlying calculations. Balance equations use reduced exact fractions so a substitution check never claims that a rounded decimal is an exact solution. Quarter-unit triangle inputs retain four decimal places in their squared areas, enough to keep displayed area additions exact. Axis labels preserve quarter-step tick values.

Rounded trigonometric coordinates, integral values, ratios, probabilities and currency amounts use the approximation symbol when needed. Exact integers and finite displayed values keep equality. A very small positive probability can display as `≈ 0`, with an explicit explanation that this does not mean impossible. Currency displays use two decimal places and state that rounding occurs only for display.

The six precision regression tests include 128 displayed balance substitutions and 25 square-area equations. All 18 mathematical tests and all 10 scene-invariant tests pass after these fixes. `content/reports/rendered-content-review.json` also records a 38-page static export review: authored text, worked steps, initial model parameters, graded answers and static figure descriptions agree with source data. That review records HTML and lesson hashes and does not claim a browser session or a visual accessibility audit.

## Reproduce

```sh
node --import tsx scripts/validate-lessons.ts
node --import tsx --test tests/math/*.test.ts
python scripts/verify-symbolic.py
```

The Python audit requires SymPy 1.14.0. Run `validate-lessons.ts --write` only when intentionally updating the checked status of content. Any authored-content change requires fresh numerical/symbolic evidence and fresh browser evidence for the changed lesson; do not reuse an old content hash.

Browser interaction, layout, accessibility and production-route evidence are separate from mathematical evidence. Passing these numerical checks is not a claim that those other checks have run.
