import test from 'node:test';
import assert from 'node:assert/strict';
import { getLessons } from '../../lib/content/catalog';
import { hashValue } from '../../lib/curriculum/ingest';
import { qualifyBrowserEvidence } from '../../lib/curriculum/browser-fingerprint';
import type { UnitEvidence } from '../../lib/curriculum/types';
import { applyProductionEvidence, publicationCandidates, type ProductionEvidence } from '../../lib/publishing/evidence';

const lesson = getLessons()[0];
const origin = 'https://math.example', source = 'a'.repeat(40), commit = 'b'.repeat(40), fingerprint = 'c'.repeat(64);
const unit: UnitEvidence = { lessonId: lesson.id, sourceCommit: source, contentHash: hashValue(lesson),
  mathematical: { status: 'passed', checks: 4, validatorVersion: 'test' },
  browser: { status: 'passed', buildFingerprint: fingerprint, reportHash: 'd'.repeat(64), screenshotFingerprint: 'e'.repeat(64) } };
const smoke = (): ProductionEvidence => ({ schemaVersion: 1, baseUrl: origin, verifiedAt: new Date().toISOString(), passed: true, lessonCount: 1,
  checks: [{ path: lesson.route, passed: true, status: 200, lessonId: lesson.id, contentHash: hashValue(lesson) }] });

test('production evidence promotes only the exact tested revision and becomes idempotent', () => {
  const candidates = publicationCandidates([unit], [lesson], source, origin);
  const updated = applyProductionEvidence([unit], candidates, [lesson], smoke(), origin, commit);
  assert.equal(updated[0].publication?.url, new URL(lesson.route, origin).toString());
  assert.equal(updated[0].publication?.commit, commit);
  assert.equal(publicationCandidates(updated, [lesson], source, origin).length, 0);
  assert.equal(unit.publication, undefined);
});

test('changed content, source or renderer cannot inherit production evidence', () => {
  assert.equal(publicationCandidates([unit], [{ ...lesson, intuition: lesson.intuition + ' Revised.' }], source, origin).length, 0);
  assert.equal(publicationCandidates([unit], [lesson], 'f'.repeat(40), origin).length, 0);
  const stale = qualifyBrowserEvidence([unit], 'f'.repeat(64));
  assert.equal(publicationCandidates(stale, [lesson], source, origin).length, 0);
});

test('production promotion rejects wrong origins, failed checks, stale reports and mismatched HTML hashes', () => {
  for (const invalid of [
    { ...smoke(), baseUrl: 'https://other.example' },
    { ...smoke(), passed: false },
    { ...smoke(), verifiedAt: '2000-01-01T00:00:00.000Z' },
    { ...smoke(), checks: [{ ...smoke().checks[0], contentHash: 'f'.repeat(64) }] },
    { ...smoke(), checks: [] },
  ]) assert.throws(() => applyProductionEvidence([unit], [unit], [lesson], invalid, origin, commit));
});
