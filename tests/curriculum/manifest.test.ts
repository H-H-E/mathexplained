import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { buildManifest, hashValue } from '../../lib/curriculum/ingest';
import type { LessonInput, MathPack, Snapshot, UnitEvidence } from '../../lib/curriculum/types';

const pack = JSON.parse(fs.readFileSync('content/source/math-pack.json', 'utf8')) as MathPack;
const snapshot = JSON.parse(fs.readFileSync('content/source/snapshot.json', 'utf8')) as Snapshot;
const lesson: LessonInput = { id: 'counting-test', title: 'Counting test', sourceConceptIds: ['k-number'], route: '/lessons/k/number/counting-test/', validation: { status: 'passed' } };
const evidence: UnitEvidence = { lessonId: lesson.id, sourceCommit: snapshot.commit, contentHash: hashValue(lesson), mathematical: { status: 'passed', checks: 5, validatorVersion: 'test' }, browser: { status: 'passed' }, publication: { status: 'published', url: 'https://example.org/lessons/k/number/counting-test/', commit: '1'.repeat(40), verifiedAt: '2026-11-28T00:00:00Z' } };

test('every source concept, course and relationship survives normalization with original semantics', () => {
  const manifest = buildManifest(pack, snapshot);
  assert.equal(manifest.coverage.totalSourceConcepts, 281); assert.equal(manifest.coverage.hardPrerequisiteLinks, 378);
  assert.equal(manifest.coverage.recommendedPreparationLinks, 66); assert.equal(manifest.coverage.partOfLinks, 42);
  assert.equal(manifest.coverage.sourceCourses, 24); assert.equal(manifest.diagnostics.missingCurriculumMappings.length, 0);
  assert.deepEqual(manifest.relationships, pack.edges); assert.deepEqual(manifest.courses, pack.courses);
  for (const concept of manifest.concepts) {
    for (const id of concept.prerequisites) assert(pack.edges.some((e) => e.type === 'PREREQUISITE' && e.from === id && e.to === concept.id));
    for (const id of concept.recommendedPreparation) assert(pack.edges.some((e) => e.type === 'BUILDS_ON' && e.from === id && e.to === concept.id));
  }
});

test('planning slots and author assertions cannot claim independently validated or published coverage', () => {
  const empty = buildManifest(pack, snapshot);
  assert.equal(empty.coverage.explanationUnitsPlanned, 281); assert.equal(empty.coverage.unitsGenerated, 0);
  const authored = buildManifest(pack, snapshot, [lesson]);
  assert.equal(authored.coverage.unitsGenerated, 1); assert.equal(authored.coverage.unitsMathematicallyValidated, 0); assert.equal(authored.coverage.unitsPublished, 0);
  const published = buildManifest(pack, snapshot, [lesson], authored, [evidence]);
  assert.equal(published.coverage.unitsPublished, 1);
  assert.equal(published.concepts.find((c) => c.id === 'k-number')?.status, 'partially-covered');
  assert.equal(buildManifest(pack, snapshot, [{ ...lesson, title: 'Edited counting' }], published, [evidence]).coverage.unitsMathematicallyValidated, 0);
});

test('changed upstream concepts invalidate prior evidence until reverified against the new commit', () => {
  const original = buildManifest(pack, snapshot, [lesson], undefined, [evidence]);
  const changedPack = structuredClone(pack); changedPack.nodes[0]!.name = 'Changed association';
  const changedSnapshot = { ...snapshot, commit: '2'.repeat(40) };
  const stale = buildManifest(changedPack, changedSnapshot, [lesson], original, [evidence]);
  assert.equal(stale.coverage.unitsPublished, 0); assert(stale.units.find((u) => u.id === lesson.id)?.sourceChanged);
  const repeated = buildManifest(changedPack, changedSnapshot, [lesson], stale, [evidence]);
  assert(repeated.units.find((u) => u.id === lesson.id)?.sourceChanged);
  const reverified = buildManifest(changedPack, changedSnapshot, [lesson], repeated, [{ ...evidence, sourceCommit: changedSnapshot.commit }]);
  assert.equal(reverified.coverage.unitsPublished, 1);
});

test('duplicates, invented curriculum IDs and unsafe routes are rejected, while canonical hashes ignore key order', () => {
  assert.throws(() => buildManifest(pack, snapshot, [{ ...lesson, route: '/lessons/../../secrets/' }]));
  assert.throws(() => buildManifest(pack, snapshot, [{ ...lesson, sourceConceptIds: ['invented-standard'] }]));
  assert.throws(() => buildManifest(pack, snapshot, [lesson, lesson]));
  assert.equal(hashValue({ z: 2, a: 1 }), hashValue({ a: 1, z: 2 }));
});
