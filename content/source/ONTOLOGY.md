# Atlas ontology

Code: `src/atlas/core/types.ts` (schema), `validate.ts`, `graph.ts`, `paths.ts`, `mastery.ts`. Every pack carries `schemaVersion`. Learner state carries its own version.

## Entities
- **Node** (instructional concept). Fields: `id, name, aliases, description, subject, domain, type, grades[]` (associations only), `progressionFamily`, plus optional `difficulty/importance/estimatedMinutes` (author estimates). Also `misconceptions, examples, assessment[{prompt, answerGuidance, successCriteria[]}], teachingIdeas, whyItMatters, sources[{statementId}]` and `legacy` (math only). `introduced`/`masteryExpected` are optional and never inferred.
- **CurriculumStatement**. Fields: `id, sourceId, grade, kind (BIG_IDEA | CURRICULAR_COMPETENCY | CONTENT), locator, paraphrase`, optional `officialExcerpt` (short and verbatim) and optional `officialText` (only where redistribution is permitted; empty for BC science).
- **Alignment**: statement ↔ node, many-to-many, with `precision` (exact/supporting) and `reviewStatus`. BC's three elements are **not** chained into a Big Idea → Competency → Content hierarchy.
- **Source**: registry of publishers, URLs, fetch and review dates.

## Edges (direction is foundational → dependent)
| Type | Gating | Symmetric | Meaning |
|---|---|---|---|
| PREREQUISITE | **yes** | no | A is necessary before B |
| BUILDS_ON | no | no | A is recommended preparation for B |
| PART_OF | no | no | A is a component of whole B |
| RELATED_TO | no | yes | Semantic association |
| CONTRASTS_WITH | no | yes | Often confused or compared |
| APPLIES_TO | no | no | Skill A is applied in B |
| EXAMPLE_OF | no | no | A is an instance of B |
| REQUIRES_VOCABULARY | no | no | Term A is used in B |
| SAME_CONCEPT_AT_HIGHER_LEVEL | no | no | A reappears in more depth as B |
| CROSS_CURRICULAR | no | yes | Optional link to another subject (off by default) |
| COMMON_MISCONCEPTION_LINK | no | yes | Shares a misconception |
| CAUSES / CONTRIBUTES_TO | no | no | Reserved for future Socials |

Only PREREQUISITE gates a learning path. Symmetric edges can be traversed from both ends. Cycles are rejected **only** among gating edges; semantic cycles are allowed. Enum checks use own-property lookup, so `toString` is rejected. Invalid edges are quarantined, kept for audit and left out of the operational index.

## Provenance
Every edge has `strength, rationale, provenance {sourceType: official | inferred | expert-authored, sourceIds, author/method, confidence, reviewStatus}`. All science edges and alignments are `inferred` / `awaiting-review`, and all were AI-authored. Math edges are legacy-imported inference from the original map. Confidence numbers are author judgements, not calibrated probabilities. BC publishes standards, not a prerequisite graph.

## Learner and evidence model (`mastery.ts`, `store/learner.ts`)
- Statuses: unknown, not-assessed, emerging, developing, proficient, mastered, needs-review. Self-reports are stored separately and never count as assessment evidence.
- Evidence events are immutable. Fields: `{id, learnerId, assessmentId, attemptId, itemId, timestamp, nodeIds, score, maxScore, reliability, source, direct|contextual, rationale}`. Validation rejects non-finite values, out-of-range scores, bad or future dates, repeated targets and oversized imports. Exact replay is idempotent. The same id with a different payload is reported as a conflict, and the original is kept.
- **Proficient** needs ≥2 independent positive direct observations, weighted mean ≥0.75 and direct weight ≥1.2. **Mastered** needs ≥3 positives across ≥2 occasions, mean ≥0.9 and weight ≥2. Zero-reliability, contextual and self-report records never qualify.
- Sparse evidence stays not-assessed, and unknown is not weak. Contextual negatives cannot downgrade directly supported skills. There is no propagation to prerequisites.
- **These thresholds are author heuristics, not validated psychometrics.** The UI labels estimates as provisional.

## Paths
`learningPlan` follows the full gating closure (every AND branch) and returns topological stages of parallel-ready steps. It marks steps check-first (unassessed) or practice (evidence of weakness). A satisfied target returns `reached`. Satisfied intermediates stop traversal without marking their ancestors. A cycle returns an actionable error. Priority within a stage is a documented weighted heuristic, not an optimal schedule. `foundationAnalysis` counts distinct struggling descendants and separates evidenced gaps from unassessed candidates. It never claims causation.
