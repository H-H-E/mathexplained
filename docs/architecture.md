# Architecture

The public application combines a Next.js navigation shell with standalone static lesson documents. It is intentionally possible to understand any published explanation without React or JavaScript. The build validates typed lesson JSON, refreshes source mappings from a pinned snapshot, copies locally installed fonts, bundles the shared browser runtime into five lazy scene families, and writes each HTML document under a permanent nested path.

## Data boundaries

1. `content/source/` preserves the original mathematics pack, crosswalk, core schema/validator and provenance. Snapshot files carry hashes and upstream commit attribution.
2. `content/manifest.json` normalizes concept IDs, exact relationship types, BC course associations, alignments, source references and instructional units. Planned slots are explicitly unfinished.
3. `content/lessons/` contains original teaching text, numerical check claims, constrained scene parameters, worked examples, practice and misconceptions.
4. `content/verification.json` contains independent evidence tied to both source revision and canonical lesson hashes. It never trusts an author's own validation field.
5. Private Blob stores unfinished generation jobs and previews. Only reviewed Git commits become the published collection.

## Visualization

Sixteen scene kinds are split across arithmetic, algebra, geometry, statistics and calculus modules. Each renderer is a pure function of an allowlisted finite parameter record. It returns accessible SVG, a text summary, a data table and numerical observations for independent tests. The server and client use the same functions. The browser loads a small controller plus only the requested mathematical family; there is no per-page copy of an application bundle.

The models deliberately have limited mathematical scope. For example, the derivative and Riemann scenes model x², the distribution is binomial with independent trials and constant success probability, and compound interest is annual without withdrawals or fees. Generation cannot claim a scene visualizes mathematics it does not implement. Unsupported topics go to review until a suitable scene exists.

## Learning and assessment

Lessons lead with a question and intuition, then a model, definition, worked reasoning, misconception, graduated practice and connections. Typed answers use a bounded mathematical parser, allowing equivalent expressions without executing code. Feedback assesses a numeric answer only; the application does not infer diagnosis, mastery or a knowledge gap from page visits or unattempted work. Practice does not transmit learner responses.

## Deployment

Vercel serves static HTML and assets alongside Node.js API functions. Server functions never write content into the ephemeral filesystem. New drafts persist in private Blob; reviewed publication uses GitHub Actions OIDC and the job's GITHUB_TOKEN to create a branch and PR. Merging reviewed content triggers Vercel's Git integration. The worker verifies the merged PR and actual production document before changing the durable job state to published.

Read `generation-pipeline.md`, `math-verification.md` and `qa.md` for the detailed contracts and evidence limits.
