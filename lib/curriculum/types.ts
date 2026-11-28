import type { Alignment, AtlasNode, CurriculumStatement, Edge, Source, SubjectPack } from '../../content/source/core/types';

export type { Alignment, AtlasNode, CurriculumStatement, Edge, Source };

export interface SourceCourse {
  id: string;
  grade: number;
  title: string;
  url: string;
  standards: string[];
}

export interface MathPack extends SubjectPack {
  courses: SourceCourse[];
  extraction?: Record<string, unknown>;
}

export interface Snapshot {
  schemaVersion: 1;
  repository: string;
  commit: string;
  retrievedAt: string;
  method: string;
  rights: string;
  files: { upstreamPath: string; localPath: string; sha256: string }[];
}

export interface SourceReference {
  statementId: string;
  sourceId: string;
  url: string;
  sourceTitle: string;
  publisher: string;
  locator: string;
  kind: CurriculumStatement['kind'];
  textStatus: string;
  alignmentPrecision: Alignment['precision'];
  reviewStatus: Alignment['reviewStatus'];
}

export interface UnitEvidence {
  lessonId: string;
  sourceCommit?: string;
  /** SHA-256 of canonical lesson JSON; reports cannot validate a different draft. */
  contentHash: string;
  mathematical?: { status: 'passed' | 'failed' | 'needs-review'; checks: number; validatorVersion: string; checkedAt?: string };
  browser?: { status: 'passed' | 'failed'; checkedAt?: string; reportPath?: string; buildFingerprint?: string; screenshotFingerprint?: string; reportHash?: string };
  publication?: { status: 'published'; url: string; commit: string; verifiedAt: string };
}

export interface LessonInput {
  id: string;
  title: string;
  sourceConceptIds: string[];
  grades?: number[];
  domain?: string;
  route: string;
  /** Author-supplied fields are retained but never accepted as independent evidence. */
  validation?: { status: 'pending' | 'passed' | 'needs-review' | 'failed'; reviewedBy?: string; checksRun?: number; notes?: string[] };
  [key: string]: unknown;
}

export interface ExplanationUnit {
  id: string;
  title: string;
  sourceConceptIds: string[];
  parentConceptIds: string[];
  route: string | null;
  kind: 'authored-lesson' | 'planning-slot';
  decompositionProvenance: 'authored-instructional' | 'source-concept-placeholder';
  contentHash: string | null;
  status: 'planned' | 'generated' | 'validated' | 'browser-tested' | 'published' | 'needs-review' | 'failed';
  generated: boolean;
  mathematicallyValidated: boolean;
  browserTested: boolean;
  published: boolean;
  needsHumanReview: boolean;
  sourceChanged: boolean;
  evidence: UnitEvidence | null;
}

export interface ManifestConcept {
  id: string;
  title: string;
  aliases: string[];
  domain: string;
  domainLabel: string;
  grades: number[];
  courseId: string | null;
  progressionFamily: string | null;
  sourceReferences: SourceReference[];
  alignments: Alignment[];
  relationshipIds: string[];
  prerequisites: string[];
  recommendedPreparation: string[];
  parentConceptIds: string[];
  childConceptIds: string[];
  units: string[];
  status: 'uncovered' | 'planned' | 'partially-covered' | 'needs-review';
  sourceHash: string;
}

export interface CoverageSummary {
  totalSourceConcepts: number;
  totalRelationships: number;
  hardPrerequisiteLinks: number;
  recommendedPreparationLinks: number;
  partOfLinks: number;
  sourceCourses: number;
  conceptsMappedToAuthoredUnits: number;
  conceptsWithValidatedLessons: number;
  conceptsWithPublishedLessons: number;
  explanationUnitsPlanned: number;
  authoredExplanationUnits: number;
  unitsGenerated: number;
  unitsMathematicallyValidated: number;
  unitsBrowserTested: number;
  unitsPublished: number;
  unitsNeedingHumanReview: number;
  conceptsNotYetCovered: string[];
  /** No full-standard completion claim is made from a single explanation. */
  coverageDefinition: string;
}

export interface CurriculumManifest {
  schemaVersion: 1;
  source: Snapshot & { packVersion: number; contentHash: string; packId: string };
  courses: SourceCourse[];
  sources: Source[];
  concepts: ManifestConcept[];
  relationships: Edge[];
  units: ExplanationUnit[];
  coverage: CoverageSummary;
  diagnostics: {
    sourceValidation: { ok: boolean; errors: number; warnings: number; quarantinedEdges: number };
    duplicateConceptIds: string[];
    duplicateTitles: { title: string; conceptIds: string[] }[];
    missingCurriculumMappings: string[];
    unknownLessonConceptIds: { lessonId: string; conceptId: string }[];
    duplicateLessonIds: string[];
    duplicateRoutes: string[];
    removedConceptIds: string[];
    changedConceptIds: string[];
    unchangedConcepts: number;
  };
}
