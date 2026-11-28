# Release review — 2026-11-28

## Release outcome

The initial collection contains **38 published lessons** at [Math Explained](https://mathexplained.vercel.app). The checked-in publication evidence records all 38 permanent routes as verified. Live AI Gateway generation remains blocked by account verification: no new Gateway draft completed and no newly generated lesson traversed the full generation, review, approval and publication workflow.

This review combines the lesson files, source and verification records, retained CI artifacts and the release operator's live Gateway observations. Each result below identifies the scope of its actual verification; browser fixtures do not establish successful live model generation.

## Content and remaining coverage

| Item | Verified count | Interpretation |
| --- | ---: | --- |
| Authored, published lessons | 38 | Each has two worked examples and three practice questions. |
| Worked examples | 76 | Prompts, ordered reasoning and answers are authored. |
| Practice questions | 114 | Each has a hint, explanation and numerical grading data. |
| Scene families | 16 | Bounded mathematical instruments, shared across related lessons. |
| Grades with an entry point | 13 | Kindergarten and every grade from 1 through 12. |
| Source concepts | 281 | Preserved from the pinned Curriculum Atlas snapshot. |
| Concepts with published lessons | 35 | Partial instructional coverage of those concepts. |
| Concepts without a published lesson | 246 | Still unfinished. |
| Instructional units in the manifest | 284 | 38 authored lessons plus 246 planning slots. |

Every authored lesson also contains a hook, intuition, formal definition and notation, model guidance, a misconception and correction, connected lessons, and a further challenge. Planning slots contain no completed explanation and must not be counted as published content. A lesson attached to a broad standard does not establish coverage of all its subskills; the fraction-operations source concept, for example, is represented by a narrower lesson. The collection therefore provides entry points across K–12, not a complete K–12 course sequence. Counts are derived from [the lesson files](../content/lessons/) and [the manifest](../content/manifest.json).

The 16 scene families are counters, base ten, arrays, number line, fraction bars, ratios, balance equations, coordinate lines, quadratics, right triangles, unit circle, probability distributions, statistics, compound interest, derivatives and Riemann sums.

## Recorded release evidence

| Evidence | Observed result | Scope |
| --- | --- | --- |
| [Deterministic mathematics report](../content/reports/math-validation.json) | 371 checks; all 38 lessons pass | Structured numerical claims, sampled identities and grading-answer correspondence. |
| [Independent SymPy report](../content/reports/symbolic-validation.json) | 254 passes: 219 numerical/sample checks and 35 symbolic checks | A separate parser and symbolic engine check the enumerated claims. |
| [Static export review](../content/reports/rendered-content-review.json) | 2,203 correspondence checks; all 38 exports pass | Authored text, examples, practice data, initial controls, standard/enlarged SVGs, tables, links and content-hash metadata agree with their inputs. |
| [Initial release browser run](https://github.com/H-H-E/mathexplained/actions/runs/46169487048), revision `1abe6fd` | 136 expected passes; zero skipped, unexpected or flaky tests; zero global errors | The raw browser-report SHA-256 matches the lesson evidence reviewed for release commit `9745cef`. The artifact contains 63 screenshots. |
| [Recovery release quality run](https://github.com/H-H-E/mathexplained/actions/runs/46171794666), revision `e5e013f` | 137 browser tests pass; TypeScript, all 66 unit/platform/math/scene/curriculum tests, production build and mobile delivery checks pass | Adds a fully mocked regression for expired active jobs, account pauses and attempt exhaustion. This does not claim live model success. |
| Initial production verification | 38 published routes, verified at `2026-11-28T17:20:14.443Z` | The initial proof identifies publication commit `290a4840c38404f23517d47e0efbb21a115d4711`; [current publication records](../content/verification.json) retain the latest independently checked route evidence. |
| [HTML export report](../content/reports/html-export.json) | 38 standalone documents | Export availability is recorded separately from deployed-route verification. |

The browser suite covers lesson routes with and without JavaScript, controls and grading, keyboard interaction, scene-family layouts at desktop/tablet/mobile widths, automated accessibility checks, print/reduced-motion behavior and navigation. See [QA scope](qa.md). Selected visual inspection found no blocking clipping in the reviewed states; enlarged diagrams provide readable full-scale figures on narrow screens. These observations do not certify every parameter combination, every browser or complete WCAG conformance. The earlier canceled diagnostic run was not used as a complete passing release suite.

The recovery release artifact is `15274345915`, with GitHub-recorded SHA-256 `02d9786f8612eba88767ca0fdebeb7ea90e5eb5305d802ad97afedfc3a89f70b`. It refreshes browser evidence against the final implementation rather than carrying forward evidence from the previous renderer/application fingerprint. Production route verification remains a separate check after deployment.

Its three cold mobile fixtures delivered 8.5–9.7 KB of JavaScript, first contentful paint at 488–496 ms and measured interaction round trips of 126–145 ms. These are Chromium lab measurements at 390 × 844 with fourfold CPU slowdown, 150 ms latency and 1.6 Mbit/s download; they are not field INP measurements or physical-device guarantees.

## Source integrity

The upstream `H-H-E/curriculum-atlas` repository remains a read-only source. Its snapshot is pinned to commit `143274e78b31db40869accc37eda45bc3d632db6`. All six copied source files match the SHA-256 values in [the snapshot record](../content/source/snapshot.json). The manifest preserves 281 concepts, 486 relationships and 24 courses; source validation reports zero errors, warnings or quarantined edges. Relationship counts are 378 prerequisite, 66 recommended-preparation and 42 part-of links. Source wording is separate from the authored teaching material. The graph's inferred relationships are navigation guidance, not official enrolment requirements or a learner diagnosis. See [source provenance](../content/source/README.md).

## Incomplete Gateway workflow

Live Gateway requests stopped at the access check before a draft was produced. The initial application grouped HTTP 401 and 403 under one authentication error, so that job record alone does not distinguish an invalid credential from an account restriction. The release operator separately observed Vercel's **Add a Card** account-verification requirement before free Gateway credits could become available. The account owner must complete that step before another live generation attempt can proceed.

The server-side generation, durable-job, review and publishing mechanisms are implemented and have automated checks, but those checks do not establish successful live Gateway generation. No 39th lesson was created, no generated draft received independent mathematical/pedagogical approval, and no new Gateway lesson completed end-to-end publication. After account verification, the remaining release exercise is one bounded generation job, independent draft review, approval, and verification of the resulting permanent public document. Existing publication of the 38 authored lessons does not complete that exercise.

## Mathematical and instructional limits

Practice grading compares numerical results within a declared tolerance. It accepts equivalent expressions but does not evaluate a learner's written reasoning, diagnose misconceptions or establish mastery. Automated mathematics checks establish their enumerated calculations and identities; numerical samples are not general proofs, and neither the TypeScript checks nor SymPy certify all prose or pedagogy.

Generation uses a fixed schema and the 16 implemented scene families. It cannot presently produce arbitrary visual models for the remaining curriculum. Several instruments deliberately have narrow domains: the calculus scenes use `x²`, and the displayed left/right integral bounds rely on that function increasing over the positive interval shown. New lessons require both mathematical and instructional review, with fresh evidence tied to changed content. See [mathematical verification](math-verification.md) and [the generation pipeline](generation-pipeline.md).
