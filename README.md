# Math Explained

A visual mathematics library built as a collection of small, interactive instruments. Change a number, watch the mathematics respond, follow why the method works, and check your understanding.

The application targets **https://mathexplained.vercel.app**. A production URL is considered live only after the deployment and route checks pass. Source: [H-H-E/mathexplained](https://github.com/H-H-E/mathexplained).

## What is included

- 38 original lessons, 76 worked examples, 114 graded practice questions, and an entry point in every grade from K through 12.
- 16 mathematically constrained SVG instruments in 5 separately loaded families: arithmetic, algebra, geometry, statistics and calculus.
- Actual nested HTML documents under `public/lessons/`, including semantic text and static figures without JavaScript.
- Library search, grade/topic navigation, 24 separate BC course pathways, prerequisite/helpful-preparation browsing, print styles and an honest coverage dashboard.
- Server-side Vercel AI Gateway generation, private durable jobs and previews, independent mathematical checks, author review and a controlled GitHub pull-request publisher.

## Curriculum coverage

The source is a read-only snapshot of [Curriculum Atlas](https://github.com/H-H-E/curriculum-atlas), commit `143274e78b31db40869accc37eda45bc3d632db6`.

| Source entity | Count |
|---|---:|
| Concepts |281|
| Relationships |486|
| Prerequisite links |378|
| Helpful-preparation links |66|
| Part–whole links |42|
| BC course pathways |24|
| Source concepts mapped to the first 38 lessons |35|

The initial collection is partial coverage. A lesson can address one subskill of a broad concept. Unwritten concepts remain visible; planning slots are never called completed explanations. `content/manifest.json` and `/admin/` distinguish generated, mathematically checked, browser-tested and confirmed published units using hash-bound evidence.

BC publishes curriculum standards, not this prerequisite graph. Relationships in the source were inferred by its authors. Grade/course associations do not imply enrolment requirements or learner mastery. Source wording remains attributed to the Province of British Columbia.

## Run locally

Use Node 24 and npm. Dependencies and model integration APIs are pinned by `package-lock.json`.

```sh
npm ci
npm run build
npm run dev
```

The normal development origin is `http://localhost:3000`. The managed preview adapter also accepts an explicitly supplied host/port. Paid generation is disabled unless administrator authentication, a private Blob connection, Gateway authentication and budget controls are configured. See `.env.example` and `docs/deployment.md`.

## Verify

```sh
npm run typecheck
npm test
npm run validate:lessons
python scripts/verify-symbolic.py
npm run build
npx playwright install --with-deps chromium
CAPTURE_SCREENSHOTS=1 npm run test:browser
node --import tsx scripts/measure-performance.ts
node --import tsx scripts/browser-evidence.ts
npm run sync:curriculum
node --import tsx scripts/verify-production.ts --base-url https://mathexplained.vercel.app
```

The symbolic validator needs SymPy. The JavaScript evaluator uses a bounded parser, never eval. The independent Python verifier uses a separate bounded AST. Numerical sampling is not a proof; specified symbolic claims and numerical answers are checked, while prose and pedagogy remain editorial responsibilities.

GitHub Actions runs the build, unit, mathematical and browser gates and stores screenshots/reports. A missing local browser is reported as unexecuted verification, not a pass.

## Add or generate explanations

Existing lessons are free to search. Open `/generate/`, enter a question, and use author access to draft missing explanations. The owner reviews the preview and its checks, then approves a publication request. A scheduled/manual GitHub Actions worker rechecks the exact draft and opens a PR. Merging the reviewed PR triggers Vercel; no manual application rebuild is required.

CLI generation is also available with server-side credentials loaded securely:

```sh
npm run generate -- --prompt "Explain equivalent fractions visually" --concept 5-fractions
npm run generate -- --batch-grade 6 --domain ratio --limit 5 --dry-run
npm run generate -- --resume JOB_ID
```

Use `npm run generate -- --help` for current options. Select an exact source concept from the manifest; a dry run lists candidates without spending. Unsupported visualization needs remain in review. A completed job with identical versioned inputs is reused; revisions create a new stable job identity.

## Refresh the curriculum

```sh
npm run sync:curriculum
npm run sync:curriculum -- --source-dir /absolute/path/to/read-only/curriculum-atlas
npm run coverage
```

The default sync reads the pinned vendored snapshot and combines it with current authored lessons and independent evidence. External synchronization records the new commit and hashes, detects changed/removed concepts and invalidates stale evidence. It never writes to Curriculum Atlas or regenerates unchanged lesson content automatically.

## Architecture guide

- `docs/architecture.md`: rendering, data and deployment boundaries.
- `docs/content-schema.md`: lesson and visualization contracts.
- `docs/generation-pipeline.md`: jobs, Gateway, budgets, authentication and publication.
- `docs/math-verification.md`: numerical/symbolic evidence and limitations.
- `docs/qa.md`: browser, accessibility and production evidence.
- `docs/deployment.md`: Vercel configuration and owner operations.
- `THIRD_PARTY_NOTICES.md`: curriculum rights, fonts and design-skill attribution.

Read `AGENTS.md` before editing. Preserve the separation between source standards, inferred relationships, authored instruction and actual learner evidence.
