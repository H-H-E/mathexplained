# Pinned Curriculum Atlas snapshot

The JSON, ontology, and validator files in this directory are exact copies from `H-H-E/curriculum-atlas`, pinned by `snapshot.json`. The source repository is read-only. Its commit SHA and every copied file's SHA-256 are recorded; the sync command rejects modified snapshots.

The original validator is retained unchanged in `core/validate.ts`, with its original type definitions in `core/types.ts`. Our ingestion calls that validator before accepting a snapshot.

The source contains 281 concepts, 486 relationships, 281 Content statements and alignments, and 24 course definitions. These counts are recomputed from the data. There are 378 `PREREQUISITE` links, 66 non-gating `BUILDS_ON` links, and 42 `PART_OF` links. Every relationship retains its original ID, direction, rationale, and inference/review metadata. The source graph's prerequisite suggestions are independent educational inferences, not official BC enrolment rules.

Grade associations indicate where content appears, not when a learner must have mastered it. Senior pathways remain separate, including Computer Science and History of Mathematics; no concept is silently dropped.

Curriculum wording is copyright Province of British Columbia. This is a user-authorized transformation of their existing Curriculum Atlas repository. No open licence or public-domain claim is made over BC text. This independent resource is not endorsed by the Province. Original provenance and rights limitations are retained in `DATA-PROVENANCE.md` and the pack's `meta` object.

Our explanation prose, diagrams, examples, and instructional decomposition are authored separately from the official standards. A planned slot is not a completed explanation. One explanation attached to a broad source standard does not certify complete instructional coverage of that standard.
