import { createHash } from 'node:crypto';
import { validatePack } from '../../content/source/core/validate';
import type { CurriculumManifest, ExplanationUnit, LessonInput, ManifestConcept, MathPack, Snapshot, UnitEvidence } from './types';

/** Shared by generators and independent verifiers; stable across JSON key order. */
export function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).filter((k) => (value as Record<string, unknown>)[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${stableJson((value as Record<string, unknown>)[k])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

export function hashValue(value: unknown): string {
  return createHash('sha256').update(stableJson(value)).digest('hex');
}

function duplicates(values: string[]): string[] {
  const seen = new Set<string>();
  return [...new Set(values.filter((value) => seen.has(value) || !seen.add(value)))];
}

export function buildManifest(
  pack: MathPack,
  snapshot: Snapshot,
  lessons: LessonInput[] = [],
  previous?: CurriculumManifest,
  evidence: UnitEvidence[] = [],
): CurriculumManifest {
  const checked = validatePack(pack);
  if (!checked.ok) {
    throw new Error(`Curriculum source failed its own validator: ${checked.issues.filter((i) => i.level === 'error').map((i) => `${i.code}: ${i.message}`).join('; ')}`);
  }
  if (!/^[0-9a-f]{40}$/.test(snapshot.commit)) throw new Error('Source must be pinned to a full 40-character Git commit SHA.');
  const conceptIds = new Set(pack.nodes.map((n) => n.id));
  const previousConcepts = new Map(previous?.concepts.map((n) => [n.id, n]) ?? []);
  const previousUnits = new Map(previous?.units.map((n) => [n.id, n]) ?? []);
  const reports = new Map(evidence.map((e) => [e.lessonId, e]));
  const sourceMap = new Map(pack.sources.map((s) => [s.id, s]));
  const statementMap = new Map(pack.statements.map((s) => [s.id, s]));
  const duplicateLessonIds = duplicates(lessons.map((l) => l.id));
  const duplicateRoutes = duplicates(lessons.map((l) => l.route));
  const unknownLessonConceptIds = lessons.flatMap((lesson) => lesson.sourceConceptIds.filter((id) => !conceptIds.has(id)).map((id) => ({ lessonId: lesson.id, conceptId: id })));
  if (duplicateLessonIds.length || duplicateRoutes.length || unknownLessonConceptIds.length) {
    throw new Error(`Invalid lesson mapping: ${JSON.stringify({ duplicateLessonIds, duplicateRoutes, unknownLessonConceptIds })}`);
  }
  for (const lesson of lessons) {
    if (!lesson.id || !lesson.title || !Array.isArray(lesson.sourceConceptIds)) throw new Error('Lesson needs id, title and sourceConceptIds.');
    if (!/^\/lessons\/(?:[a-z0-9-]+\/)+$/.test(lesson.route)) throw new Error(`Unsafe or non-canonical nested lesson route: ${lesson.route}`);
  }

  const concepts: ManifestConcept[] = pack.nodes.map((node) => {
    const alignments = pack.alignments.filter((a) => a.nodeId === node.id);
    const incident = pack.edges.filter((e) => e.from === node.id || e.to === node.id);
    const sourceReferences = alignments.map((alignment) => {
      const statement = statementMap.get(alignment.statementId)!;
      const source = sourceMap.get(statement.sourceId)!;
      return {
        statementId: statement.id, sourceId: source.id, url: statement.url ?? source.url,
        sourceTitle: source.title, publisher: source.publisher, locator: statement.locator,
        kind: statement.kind, textStatus: statement.textStatus ?? (statement.officialText ? 'official-text' : 'authored-paraphrase'),
        alignmentPrecision: alignment.precision, reviewStatus: alignment.reviewStatus,
      };
    });
    return {
      id: node.id, title: node.name, aliases: node.aliases ?? [], domain: node.domain,
      domainLabel: node.domainLabel ?? node.domain, grades: [...node.grades], courseId: node.course ?? null,
      progressionFamily: node.progressionFamily ?? null, sourceReferences, alignments,
      relationshipIds: incident.map((e) => e.id),
      prerequisites: incident.filter((e) => e.type === 'PREREQUISITE' && e.to === node.id).map((e) => e.from),
      recommendedPreparation: incident.filter((e) => e.type === 'BUILDS_ON' && e.to === node.id).map((e) => e.from),
      parentConceptIds: incident.filter((e) => e.type === 'PART_OF' && e.from === node.id).map((e) => e.to),
      childConceptIds: incident.filter((e) => e.type === 'PART_OF' && e.to === node.id).map((e) => e.from),
      units: [], status: 'uncovered',
      sourceHash: hashValue({ node, alignments, statements: alignments.map((a) => statementMap.get(a.statementId)), relationships: incident }),
    };
  });
  const changedConceptIds = concepts.filter((n) => previousConcepts.has(n.id) && previousConcepts.get(n.id)?.sourceHash !== n.sourceHash).map((n) => n.id);
  const changed = new Set(changedConceptIds);
  const units: ExplanationUnit[] = lessons.map((lesson) => {
    const contentHash = hashValue(lesson);
    const report = reports.get(lesson.id);
    const matchingReport = report?.contentHash === contentHash ? report : null;
    const previousWasStale = previousUnits.get(lesson.id)?.sourceChanged ?? false;
    const sourceChanged = (previousWasStale || lesson.sourceConceptIds.some((id) => changed.has(id))) && matchingReport?.sourceCommit !== snapshot.commit;
    const mathematical = matchingReport?.mathematical;
    const mathematicallyValidated = !sourceChanged && mathematical?.status === 'passed' && mathematical.checks > 0 && !!mathematical.validatorVersion;
    const browserTested = mathematicallyValidated && matchingReport?.browser?.status === 'passed';
    const publication = matchingReport?.publication;
    const published = browserTested && publication?.status === 'published' && /^https:\/\//.test(publication.url) && /^[0-9a-f]{40}$/.test(publication.commit) && !Number.isNaN(Date.parse(publication.verifiedAt));
    const failed = mathematical?.status === 'failed' || matchingReport?.browser?.status === 'failed';
    const needsHumanReview = sourceChanged || mathematical?.status === 'needs-review' || lesson.validation?.status === 'needs-review';
    const status = sourceChanged ? 'needs-review' : failed ? 'failed' : needsHumanReview ? 'needs-review' : published ? 'published' : browserTested ? 'browser-tested' : mathematicallyValidated ? 'validated' : 'generated';
    return {
      id: lesson.id, title: lesson.title, sourceConceptIds: [...lesson.sourceConceptIds], parentConceptIds: [...lesson.sourceConceptIds],
      route: lesson.route, kind: 'authored-lesson', decompositionProvenance: 'authored-instructional', contentHash, status,
      generated: true, mathematicallyValidated, browserTested, published, needsHumanReview, sourceChanged, evidence: matchingReport,
    };
  });
  for (const concept of concepts) {
    const authored = units.filter((u) => u.sourceConceptIds.includes(concept.id));
    if (authored.length) {
      concept.units = authored.map((u) => u.id);
      concept.status = authored.some((u) => u.needsHumanReview) ? 'needs-review' : authored.some((u) => u.published) ? 'partially-covered' : 'planned';
    } else {
      const id = `${concept.id}--planned-overview`;
      concept.units = [id];
      units.push({ id, title: concept.title, sourceConceptIds: [concept.id], parentConceptIds: [concept.id], route: null,
        kind: 'planning-slot', decompositionProvenance: 'source-concept-placeholder', contentHash: null, status: 'planned', generated: false,
        mathematicallyValidated: false, browserTested: false, published: false, needsHumanReview: false, sourceChanged: false, evidence: null });
    }
  }
  const authored = units.filter((u) => u.kind === 'authored-lesson');
  const conceptsWith = (predicate: (u: ExplanationUnit) => boolean) => new Set(authored.filter(predicate).flatMap((u) => u.sourceConceptIds));
  const publishedConcepts = conceptsWith((u) => u.published);
  const names = new Map<string, string[]>();
  for (const concept of concepts) names.set(concept.title, [...(names.get(concept.title) ?? []), concept.id]);
  return {
    schemaVersion: 1,
    source: { ...snapshot, packVersion: pack.schemaVersion, packId: pack.id, contentHash: hashValue(pack) },
    courses: pack.courses, sources: pack.sources, concepts, relationships: pack.edges, units,
    coverage: {
      totalSourceConcepts: concepts.length, totalRelationships: pack.edges.length,
      hardPrerequisiteLinks: pack.edges.filter((e) => e.type === 'PREREQUISITE').length,
      recommendedPreparationLinks: pack.edges.filter((e) => e.type === 'BUILDS_ON').length,
      partOfLinks: pack.edges.filter((e) => e.type === 'PART_OF').length, sourceCourses: pack.courses.length,
      conceptsMappedToAuthoredUnits: conceptsWith(() => true).size, conceptsWithValidatedLessons: conceptsWith((u) => u.mathematicallyValidated).size,
      conceptsWithPublishedLessons: publishedConcepts.size, explanationUnitsPlanned: units.length, authoredExplanationUnits: authored.length,
      unitsGenerated: authored.filter((u) => u.generated).length, unitsMathematicallyValidated: authored.filter((u) => u.mathematicallyValidated).length,
      unitsBrowserTested: authored.filter((u) => u.browserTested).length, unitsPublished: authored.filter((u) => u.published).length,
      unitsNeedingHumanReview: authored.filter((u) => u.needsHumanReview).length,
      conceptsNotYetCovered: concepts.filter((c) => !publishedConcepts.has(c.id)).map((c) => c.id),
      coverageDefinition: 'A concept has published coverage when at least one independently validated and browser-tested lesson mapped to it has a verified deployment URL. This is partial instructional coverage, not certification that every subskill or entire curriculum standard is complete. Planning slots are never completed lessons. Grade/course associations are not mastery expectations or enrolment prerequisites.',
    },
    diagnostics: {
      sourceValidation: { ok: checked.ok, errors: checked.issues.filter((i) => i.level === 'error').length, warnings: checked.issues.filter((i) => i.level === 'warning').length, quarantinedEdges: checked.quarantinedEdges.length },
      duplicateConceptIds: duplicates(concepts.map((n) => n.id)),
      duplicateTitles: [...names.entries()].filter(([, ids]) => ids.length > 1).map(([title, ids]) => ({ title, conceptIds: ids })),
      missingCurriculumMappings: concepts.filter((c) => !c.alignments.length).map((c) => c.id), unknownLessonConceptIds, duplicateLessonIds, duplicateRoutes,
      removedConceptIds: [...previousConcepts.keys()].filter((id) => !conceptIds.has(id)), changedConceptIds,
      unchangedConcepts: concepts.filter((c) => previousConcepts.get(c.id)?.sourceHash === c.sourceHash).length,
    },
  };
}
