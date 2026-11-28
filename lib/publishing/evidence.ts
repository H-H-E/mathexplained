import type { Lesson } from '../content/schema';
import { hashValue } from '../curriculum/ingest';
import type { UnitEvidence } from '../curriculum/types';

export type ProductionEvidence = {
  schemaVersion: number; baseUrl: string; verifiedAt: string; passed: boolean; lessonCount: number;
  checks: { path: string; passed: boolean; status: number; lessonId?: string; contentHash?: string }[];
};

export function publicationCandidates(units: UnitEvidence[], lessons: Lesson[], sourceCommit: string, origin: string): UnitEvidence[] {
  const current = new Map(lessons.map(lesson => [lesson.id, lesson]));
  return units.filter(unit => {
    const lesson = current.get(unit.lessonId);
    if (!lesson || unit.sourceCommit !== sourceCommit || unit.contentHash !== hashValue(lesson)
      || unit.mathematical?.status !== 'passed' || unit.mathematical.checks <= 0 || !unit.mathematical.validatorVersion
      || unit.browser?.status !== 'passed') return false;
    return unit.publication?.status !== 'published' || unit.publication.url !== new URL(lesson.route, origin).toString()
      || !/^[a-f0-9]{40}$/.test(unit.publication.commit) || Number.isNaN(Date.parse(unit.publication.verifiedAt));
  });
}

export function applyProductionEvidence(units: UnitEvidence[], candidates: UnitEvidence[], lessons: Lesson[], report: ProductionEvidence,
  origin: string, commit: string): UnitEvidence[] {
  const age = Date.now() - Date.parse(report.verifiedAt);
  if (report.schemaVersion !== 1 || report.baseUrl !== origin || !report.passed || report.lessonCount !== lessons.length
    || !/^[a-f0-9]{40}$/.test(commit) || !Number.isFinite(age) || age < -60_000 || age > 15 * 60_000
    || !Array.isArray(report.checks) || report.checks.some(check => !check.passed)) throw new Error('Production evidence is incomplete, stale, or from another origin.');
  const current = new Map(lessons.map(lesson => [lesson.id, lesson]));
  const selected = new Set(candidates.map(unit => unit.lessonId));
  return units.map(unit => {
    if (!selected.has(unit.lessonId)) return unit;
    const lesson = current.get(unit.lessonId);
    if (!lesson || !report.checks.some(check => check.lessonId === lesson.id && check.path === lesson.route && check.status === 200
      && check.passed && check.contentHash === unit.contentHash && check.contentHash === hashValue(lesson))) throw new Error('A production document does not match its checked lesson.');
    return { ...unit, publication: { status: 'published', url: new URL(lesson.route, origin).toString(), commit, verifiedAt: report.verifiedAt } };
  });
}
