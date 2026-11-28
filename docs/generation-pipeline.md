# On-demand generation and publication

Existing lessons are static HTML documents. New explanations are generated as typed mathematical data on the server, with Vercel AI SDK 7 and Vercel AI Gateway. No generated JavaScript is executed.

## Runtime configuration

| Variable | Purpose |
| --- | --- |
| `GENERATION_ENABLED=true` | Explicitly enables paid drafts. |
| `ADMIN_TOKEN` | At least 32 unpredictable characters; accepts an Authorization bearer header or exchanges for a four-hour HttpOnly, Secure, SameSite=Strict cookie. Never expose in public configuration. |
| `BLOB_READ_WRITE_TOKEN` | Private Vercel Blob store access. Alternatively use `BLOB_STORE_ID` with deployment OIDC. |
| `VERCEL_OIDC_TOKEN` | Automatically managed on Vercel; authenticates Gateway and optionally Blob. |
| `AI_GATEWAY_API_KEY` | Optional alternative for local/CI Gateway calls. Not needed for deployment OIDC. |
| `AI_GATEWAY_PLAN_MODEL` | Default `google/gemini-2.5-flash-lite`; structured output and free-credit eligibility checked on 2026-11-28. |
| `AI_GATEWAY_DRAFT_MODEL`, `AI_GATEWAY_REVIEW_MODEL` | Default `openai/gpt-5-mini`; structured output and free-credit eligibility checked on 2026-11-28. Calls still go through Vercel AI Gateway. |
| `AI_GATEWAY_FALLBACK_MODELS` | Optional comma-separated, live-verified model IDs. The highest fallback price is reserved. |
| `GENERATION_DAILY_BUDGET_USD` | Default 2; conservative aggregate daily allowance in UTC. |
| `GENERATION_JOB_BUDGET_USD` | Default 0.25; allowance for all calls and retries on one immutable request. |
| `GENERATION_REQUESTS_PER_HOUR` | Default 8 new jobs. Repeating the same immutable input reuses its job. |
| `GENERATION_MAX_CONCURRENCY` | Default 1, maximum 4 workers. |
| `GENERATION_MAX_ATTEMPTS` | Default 3, maximum 5. |
| `GENERATION_MAX_OUTPUT_TOKENS` | Default 7000, maximum 12000. |
| `PUBLISHING_WORKFLOW_ENABLED=true` | Enables the narrowly scoped GitHub Actions OIDC publishing workflow. |
| `NEXT_PUBLIC_SITE_URL` | The canonical HTTPS production origin, used for permanent lesson links. |

Models, pricing, schema-output support and output limits are checked against the current complete Gateway catalog before a paid call. There are no provider-specific API integrations.

Gateway credentials being present does not establish that the team's account can generate. Vercel currently requires a valid payment method to activate free credits, and free credits cover only eligible models. Complete that verification in the owner's Vercel dashboard; never enter payment details in this application. The [Gemini 2.5 Flash Lite](https://vercel.com/ai-gateway/models/google/gemini-2.5-flash-lite) and [GPT-5 mini](https://vercel.com/ai-gateway/models/openai/gpt-5-mini) provider tables marked their text providers as eligible when checked. Catalog availability alone does not prove free-credit eligibility, which is not returned by `/v1/models`. See [Gateway getting started](https://vercel.com/docs/ai-gateway/getting-started) and the [error reference](https://vercel.com/docs/ai-gateway/faq#why-did-my-ai-gateway-request-fail).

## Durable jobs

A private Blob JSON ledger contains job state, input versions, retry counters, short logs, active leases, approvals and cost reservations. All reads bypass the Blob CDN cache. All mutations use ETag conditional writes and bounded exponential conflict retry. This prevents independent serverless invocations from overwriting one another or exceeding a reservation limit in a race.

The ledger stores no administrator, Gateway or GitHub secrets. Individual checkpoint artifacts live at fixed, server-chosen paths under `math-explained/v1/jobs/job_<hash>/attempt-N/`. They include the blueprint, structured lesson, deterministic evidence, editorial review and actual rendered HTML preview. There are no production filesystem writes.

A job ID hashes the normalized prompt, source concept ID, source commit, requested revision and pipeline version. Repeating identical input returns the existing job. Changing a version creates a new job. A job created against a different source snapshot or pipeline is held for review rather than silently reinterpreted.

States are `queued`, `researching`, `drafting`, `validating`, `rendering`, `testing`, `needs-review`, `publishing`, `published`, `failed`, and `cancelled`. A successful draft always stops at `needs-review`. Three separate Gateway responsibilities are recorded: decomposition/visual planning, lesson/practice/misconception drafting, and mathematical/editorial review. Deterministic checks run independently of both authoring and reviewing models.

Next.js `after()` starts work after the durable enqueue response. A five-minute lease bounds worker ownership. Each stage records a checkpoint before proceeding. Failed jobs retain their checkpoints and use exponential retry backoff. The scheduled GitHub publisher can call `/api/publisher/resume` to restart one eligible saved job, so the learner does not need to leave a browser open.

Authentication, account verification, denied model access, exhausted Gateway credit, and invalid model/configuration failures pause automatic retries. The job records a bounded error code and requires an administrator to correct the setup and resume manually. Legacy jobs with the earlier `gateway_authentication` log also pause automatically. The same attempt and budget limits still apply; resumption never resets reservations or retry counts. A job that exhausted its attempts requires a new version after the cause is resolved. The API returns a nonsecret `canResume` flag, so the author interface can offer recovery for an expired active lease without exposing its token.

An administrator can cancel a job or explicitly resume it. Cancellation revokes the worker lease; a provider request that had already started can still consume tokens. Costs from interrupted or unknown-result requests retain their full reservation.

## Cost controls

Before each model request, a ledger transaction reserves a conservative input/output allowance based on live prices, UTF-8 prompt bytes, schema size, framing overhead, the maximum output tokens, and a safety margin. Calls with no reliable pricing fail before generation. SDK retries are disabled; the durable job controls retries and charges each attempt against the same job allowance.

If Gateway reports an actual cost, the ledger reconciles the reservation. If not, it retains the whole reservation, intentionally underusing the allowance. Vercel's project-level Gateway budget provides a second operational cap; configure it in Vercel. Gateway describes its own budget as a soft cap because the request crossing a limit may complete. Application estimates cannot guarantee provider billing is exact, particularly after upstream failures.

Amounts retained after an authentication failure or interrupted request are conservative application accounting, not proof that the provider billed that amount. Actual receipts and Gateway usage remain the billing evidence.

## Source scope and mathematical limits

The application never lets a prompt choose a filesystem path or a repository. It fixes source IDs, grade associations, source references, lesson ID and route from the ingested graph and the job ID. The model supplies only data allowed by `LessonSchema`.

Every scene is bound to its actual mathematical relationship. For example, the derivative scene is a secant/tangent demonstration for `f(x)=x²`, and the integral scene is a right-endpoint Riemann sum for `x²` on `[0,b]`. A request that needs an unsupported scene is held for review with an explicit reason. A generic unrelated visual is never counted as completed coverage.

Mathematical validation checks safe arithmetic expressions, example calculations, practice answers, domains and scene invariants. It cannot independently prove every prose claim or turn numerical samples into a general proof. The editorial model is an additional reviewer, not a trust authority. A human must review the rendered lesson and reasoning before approving a publication request. Major model-review issues or failed deterministic checks block approval.

## Administrator and public API

Public visitors can search and receive matching existing lessons without spending credits. All new paid drafts, job details, preview HTML, downloads, resumption, cancellation and approval require administrator authentication. Cookie-authenticated mutations also require a matching Origin. No authentication secret is put in a URL or client bundle.

| Endpoint | Behavior |
| --- | --- |
| `GET /api/generate?q=...` | Search matching lessons and curriculum concepts. |
| `POST /api/generate` | Return suitable existing lessons, request an explicit course/concept choice, or save a paid generation job. |
| `POST /api/admin/session` | Exchange the administrator key for an HttpOnly session; same-origin request required. |
| `GET /api/admin/status` | Nonsecret configuration readiness plus whether this browser is authenticated. |
| `GET /api/jobs` | List administrator job records. |
| `GET /api/jobs/{id}` | Read saved state, review and validation evidence. |
| `POST /api/jobs/{id}` | `{ "action": "resume" }` or `{ "action": "cancel" }`. |
| `GET /api/jobs/{id}/preview` | Private rendered HTML with CSP and noindex. |
| `GET /api/jobs/{id}/draft` | Download the typed draft JSON. |
| `POST /api/jobs/{id}/publish` | `{ "approve": true, "reviewNote": "..." }`; approve the exact immutable draft hash for a PR. |

Example command, with the administrator credential already set securely in the environment:

```sh
npm run generate -- --base-url https://YOUR-PRODUCTION-DOMAIN --prompt "Explain equivalent fractions visually" --concept SOURCE_CONCEPT_ID
npm run generate -- --batch-grade 6 --domain ratio --limit 5 --dry-run
npm run generate -- --batch-grade 6 --domain ratio --limit 5
npm run generate -- --resume job_0123456789abcdef0123456789ab
```

The command loads untracked `.env.local` if present. It never accepts a token as an argument. Batches are bounded and processed sequentially by default. `--revision 2` deliberately creates a new version; `--force` bypasses the existing-lesson suggestion but does not bypass idempotency, validation or review.

## Publication without a long-lived GitHub token

The workflow `.github/workflows/publish-approved-lessons.yml` runs only from `main`, every ten minutes, on manual dispatch, or after relevant changes reach `main`. It requests a short-lived GitHub OIDC token with audience `math-explained-publisher`. The server verifies the signature against GitHub's fixed JWKS endpoint, exact issuer/audience, time claims, immutable repository and owner IDs, source branch, workflow file and allowed event. Forks, pull-request-triggered workflows and other repository workflows are rejected.

An approved draft is claimed by one workflow run for twelve minutes. The server rechecks its immutable hash and deterministic mathematics, then returns exactly two permitted files: `content/lessons/<lesson-id>.json` and `content/generation-jobs/<job-id>.json`. The latter contains the source version, mathematical evidence, review approval and model receipts. The workflow independently enforces these path restrictions, runs validation/build/browser checks and screenshot capture, promotes hash-matched browser evidence, then commits the approved data and a fixed allowlist of locally regenerated verification/coverage metadata. It creates a branch named `lessons/<job-id>` and opens a PR using GitHub's job-scoped `GITHUB_TOKEN`. It never merges automatically.

GitHub normally suppresses additional workflow triggers caused by `GITHUB_TOKEN` writes. Therefore the publisher must run the release checks itself or explicitly dispatch a validation workflow; it must not assume that opening the PR starts ordinary pull-request CI.

The worker reports the PR coordinates back through `/api/publisher/report`. The job remains `publishing` until the PR is merged and `/api/publisher/confirm` independently verifies both the merge into `main` and the exact approved lesson's canonical hash in the production HTML. Only then is the job marked `published`. Vercel's Git integration rebuilds from the merged, auditable source commit. `export-html.ts` synchronizes the derived manifest against the current generated HTML and assets, so each deployment preserves matching browser evidence without fetching or changing Curriculum Atlas.

After reconciliation, the worker can propose a separate `evidence/<hash>` PR updating only `content/verification.json`, `content/manifest.json`, and `content/curriculum-index.json`. It requires existing mathematical and browser evidence to match the current lesson, source snapshot and build fingerprint, then runs the production smoke script against the exact public HTML hashes. An open evidence PR prevents duplicates, merged matching evidence needs no new PR, and a closed proposal is not recreated until its evidence changes. Review and merge this small metadata update to reflect live publication in public coverage. Missing or failed production evidence leaves coverage unchanged and does not block the worker from claiming another approved lesson.

Set the repository Actions variable `MATH_SITE_URL` to the production origin if it differs from `https://mathexplained.vercel.app`. Repository Settings → Actions → General must allow GitHub Actions to create pull requests. The job token has only contents, pull-request and OIDC write scopes; the separate quality workflow is read-only. Actions are pinned to exact official v6 commit SHAs verified from GitHub on 2026-11-28. The publishing script strips token and secret environment variables before running local build/test subprocesses, uses literal executable/argument arrays, and refuses unexpected files or symlinks. It preserves an existing matching branch/PR on retries and never force-pushes or automatically merges.

## Deployment verification still required

Unit tests use an injected in-memory store to exercise concurrency and authorization. Production only uses private Blob; there is no in-memory or local-filesystem fallback. A passing unit suite does not establish live Blob, Gateway, OIDC, Actions permissions or deployment readiness. The release report must state separately which live operations were verified.

Primary implementation references: [AI SDK structured output](https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data), [Gateway authentication](https://vercel.com/docs/ai-gateway/authentication-and-byok), [Gateway budgets](https://vercel.com/docs/ai-gateway/observability-and-spend/budgets), [private Blob consistent reads and ETags](https://vercel.com/docs/vercel-blob/using-blob-sdk), and [GitHub OIDC claims](https://docs.github.com/en/actions/reference/security/oidc). APIs were also checked against the installed AI SDK 7.0.184 and Blob 2.9.0 source.
