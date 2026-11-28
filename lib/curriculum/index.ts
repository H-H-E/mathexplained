import manifestData from '../../content/manifest.json';
import type { CurriculumManifest } from './types';

export const curriculum = manifestData as CurriculumManifest;
export const conceptsById = new Map(curriculum.concepts.map((concept) => [concept.id, concept]));
export const coursesById = new Map(curriculum.courses.map((course) => [course.id, course]));
export function getConcept(id: string) { return conceptsById.get(id); }
export function getCourse(id: string) { return coursesById.get(id); }
export function getConceptRelationships(id: string) { return curriculum.relationships.filter((edge) => edge.from === id || edge.to === id); }
export function getLessonsForConcept(id: string) { return curriculum.units.filter((unit) => unit.kind === 'authored-lesson' && unit.sourceConceptIds.includes(id)); }
export type { CurriculumManifest, ManifestConcept, ExplanationUnit, UnitEvidence } from './types';
