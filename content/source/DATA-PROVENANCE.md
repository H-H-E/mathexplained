# Data provenance and rights

## Mathematics (legacy VLC Math Map)
- Source: `public/vlc-math-map.html` (byte-identical, md5 `430d352750b270869f6d8c5e674d5924`). `scripts/extract-math.py` copies it into `src/atlas/data/math/math-pack.json` without dropping anything. Every record keeps its original data in a `legacy` field.
- 281 nodes, 444 legacy edges, 42 sub-topic PART_OF links, 24 courses, 562 examples. All 444 legacy arrows were marked "inferred" in the original. `prepares` → PREREQUISITE and `supports` → BUILDS_ON (non-gating). Math shows content alignments only, because the original map had no Big Ideas or Competencies.
- Official Content wording from the original project is kept as it was (a transformation of the existing user repo, not a new copy).

## Shipped BC Science K–12, ELA K–12, Social Studies K–12 (external imports)
Imported unchanged as built JSON; each passes `validatePack` with 0 errors. No `officialText` shipped. All links non-gating and `awaiting-review`. Science 432/221/1,036/1,190; ELA 109/117/1,077/1,784; Socials 232/165/539/675 (nodes/edges/statements/alignments).

## BC Science 4–10 (legacy hand-authored; no longer shown in the app)
Official sources, each retrieved 2026-09-30. Retrieving a page does not validate the curriculum or our mappings, and none has been reviewed by an educator:
- https://curriculum.gov.bc.ca/curriculum/science/4/core
- https://curriculum.gov.bc.ca/curriculum/science/5/core
- https://curriculum.gov.bc.ca/curriculum/science/6/core
- https://curriculum.gov.bc.ca/curriculum/science/7/core
- https://curriculum.gov.bc.ca/curriculum/science/8/core
- https://curriculum.gov.bc.ca/curriculum/science/9/core
- https://curriculum.gov.bc.ca/curriculum/science/10/core
- https://curriculum.gov.bc.ca/content/scienceintroduction

**Official vs authored.** `CurriculumStatement.paraphrase` is authored by VLC (AI-assisted). `officialExcerpt` is verbatim and short. `officialText` holds full official wording and is empty for BC science. The UI labels excerpts and paraphrases separately.

**Excerpt rule.** The full extracted wording stays local (`/tmp/bc/bc-statements-full.json`) and is **not shipped**, because no licence covering its redistribution has been verified. Shipped verbatim text is capped at 25 words per grade page, enforced by `scripts/check-data.ts` and `acceptance.test.ts`. Current words per grade: 4:9, 5:15, 6:14, 7:15, 8:8, 9:5, 10:10. No MIT or other licence is claimed over BC text. `bc-sci-*` ids are VLC locators ("Content item 3"), not government identifiers.

**Authored content.** All 147 concept explanations, 225 alignments and 214 relationships were authored by an AI assistant and marked `inferred` / `awaiting-review`. First Peoples nodes (6) describe place-specific knowledge in general terms, include protocol guidance, contain no traditional stories and are never scored as mastery.

**Coverage limits.** This is a representative slice: 149 of 297 extracted statements are referenced (28 Big Ideas, 75 Content, 46 Competencies). It is not complete or certified. Nodes per grade: 4:29, 5:24, 6:26, 7:25, 8:23, 9:26, 10:25. The Systems lens has one authored system (human organ systems, 9 PART_OF links).

## Rebuild
```
python3 scripts/extract-bc-science.py /tmp/bc   # needs the fetched pages in /tmp/bc
python3 scripts/build-science-statements.py
bun scripts/check-data.ts
```
