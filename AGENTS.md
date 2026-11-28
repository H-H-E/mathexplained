# Math Explained engineering and authoring rules

## Repository boundaries

All application work belongs here. Curriculum Atlas is strictly read-only. `content/source/snapshot.json` pins the source commit and byte hashes; do not change source records to make a lesson fit. Preserve original concept identifiers, relationship types, course associations, source locators, and copyright notices. BC curriculum standards and the source authors' inferred prerequisite links are separate evidence.

## Architecture

Next.js App Router supplies navigation, discovery, authoring and server APIs. Published lessons are actual `public/lessons/{grade}/{domain}/{id}/index.html` files, generated from `content/lessons/*.json`. Rewrites serve their canonical slash-terminated routes. Shared native ESM loads only the relevant SVG scene family. Every lesson contains semantic instructional HTML and a static figure before JavaScript loads.

`lib/content/schema.ts` is the content contract. `lib/scenes/specs.ts` constrains all interactive inputs. Generated content cannot include JavaScript, arbitrary HTML, paths, renderer imports, or executable formulas. `lib/mathematics/evaluate.ts` is a bounded expression parser; never replace it with eval or Function. Every numerical practice answer needs a matching independent check.

## Verification and coverage

Run `npm run typecheck`, `npm test`, `npm run validate:lessons`, `python scripts/verify-symbolic.py`, `npm run build`, and `npm run test:browser` before releasing substantive changes. Use `node --import tsx` for TypeScript scripts. Do not claim the browser suite ran when its executable is unavailable. CI installs Chromium and saves its evidence.

`content/verification.json` binds evidence to canonical lesson hashes and the source commit. Any lesson edit invalidates its evidence. A generated example is not a proof, author-supplied status is not verification, a rendered page is not a publication check, and one lesson is not complete coverage of a broad curriculum standard. Leave uncovered concepts visible. Unattempted practice is not evidence of a knowledge gap.

## Generation and publishing

Gateway calls are server-side with Vercel OIDC or AI_GATEWAY_API_KEY. Read the installed AI SDK docs before changing API usage. Confirm exact model identifiers and prices using the live Gateway catalogue. Private Blob stores versioned jobs, artifact checkpoints, leases, spend reservations and logs. Never use serverless filesystem writes or process memory as persistent storage.

Require author authentication for every paid request and publication action. Public matching may return existing lessons. Keep limits, domain guards, idempotency, compare-and-swap updates, retry backoff, safe error handling, and review gates. Unknown provider costs retain their reservation. No credentials or learner data in source, client assets, screenshots, reports, or logs.

The publishing worker runs only from reviewed `main` under a verified GitHub OIDC identity. Its own GITHUB_TOKEN writes only fixed approved content paths and trusted generated metadata, then opens a PR. Never auto-merge model output. Verify the merged PR and permanent production HTML before marking a job published. Never force-push or rewrite published history.

## Design

Read PRODUCT.md and DESIGN.md. Mathematical geometry must be exact; notebook accents must not distort it. Keep native labelled controls, keyboard and touch operation, clear text summaries, tables, reset, pause and step controls, reduced-motion defaults, and print styles. Check desktop, tablet and mobile. Do not import large UI kits or all scene families into each lesson. Preserve third-party font and source attribution.

## Agent ownership

Assign bounded file areas before parallel work. Do not let agents concurrently edit schema, package files, manifests or evidence. Integrate only after inspecting the relevant diffs and checks. Use a small number of coherent feature-branch commits and PRs.
