# Quality gates and honest evidence

The build performs strict schema and numerical validation before exporting any lesson. The unit suites cover the curriculum ingestion contract, expression grammar and injection resistance, scene invariants, authentication and same-origin checks, durable job races, cost reservations, publication claims and OIDC trust.

An independent SymPy script re-evaluates structured numerical claims through a separate bounded AST and checks selected symbolic relationships. These checks are evidence for the enumerated mathematical statements, not a proof of every sentence or a substitute for human pedagogy review.

The Playwright suite checks every published HTML route with JavaScript disabled and enabled, keyboard parameter changes, corresponding SVG/text updates, reset, playback/step controls, numerical answer grading, worked-step disclosure and refresh. It checks every scene family at 1440, 768 and 390px, including axe WCAG A/AA scans, contrast, overflow, reduced motion and print rendering. Navigation tests cover library search, grade filters, empty states, internal links/assets, and rejection of anonymous paid-generation/publication requests.

`tests/browser/global-setup.ts` snapshots exact lesson hashes before running. `scripts/browser-evidence.ts` accepts a completed passing report only when those hashes and the source commit still match. Failed, skipped, stale or partial suites cannot promote browser coverage. Mathematical-only evidence is available explicitly with `--math-only` and never claims browser testing.

Screenshots are captured when CAPTURE_SCREENSHOTS=1 and kept in the CI artifact. Visual review checks label overlap, clipped geometry and equations, mobile control usability, readable order and the intended notebook/scientific-diagram direction. Accessibility automation does not prove complete WCAG conformance.

Production smoke checks independently request the permanent documents and shared assets and exercise anonymous endpoint rejection. `scripts/verify-production.ts` writes a machine-readable report. Publication evidence requires actual deployed content; it is not inferred from an export or a model's self-assessment.

## Local environment limits

When a browser executable cannot be installed in a restricted workspace, use the approved managed preview for manual inspection and run the complete Playwright suite in GitHub Actions. Keep those evidence types distinct. Never claim that unexecuted local tests passed.

## Simulated mobile performance

`node --import tsx scripts/measure-performance.ts` starts the built application on port 3001 and measures three representative standalone lessons in Chromium at 390 × 844, with a fourfold CPU slowdown, 150 ms simulated network latency, 1.6 Mbit/s download speed and a disabled cache. It records first contentful paint, DOM readiness, transfer sizes and the interaction round trip in `test-results/mobile-performance.json`. The delivery budget is 100 KB of lesson JavaScript and 1 MB total encoded document/assets per measured page. Timings are reported rather than treated as a physical-device certification. CI retains this report beside the browser screenshots.
