/** Atlas ontology. Framework-independent: no React, no DOM. */
export const PACK_SCHEMA_VERSION = 1;

export const NODE_TYPES = [
  "skill", "concept", "knowledge", "strategy", "process", "competency", "topic", "unit", "vocabulary",
  "genre", "historical-event", "scientific-model", "lab-technique", "procedure", "programming-concept",
  "project", "assessment-target",
] as const;
export type NodeType = (typeof NODE_TYPES)[number];

/**
 * Edge types and their direction. `from -> to` always reads as the sentence in `reads`.
 * Only `gating: true` edges can block a learning path or participate in cycle rejection.
 */
export const EDGE_TYPES = {
  PREREQUISITE: { reads: "from is necessary before to (foundational -> dependent)", gating: true, symmetric: false },
  BUILDS_ON: { reads: "to builds on from; recommended preparation, never blocks", gating: false, symmetric: false },
  PART_OF: { reads: "from is part of to (component -> system/whole)", gating: false, symmetric: false },
  RELATED_TO: { reads: "from and to are related", gating: false, symmetric: true },
  CONTRASTS_WITH: { reads: "from is usefully contrasted with to", gating: false, symmetric: true },
  APPLIES_TO: { reads: "from is applied in to", gating: false, symmetric: false },
  EXAMPLE_OF: { reads: "from is an example of to", gating: false, symmetric: false },
  REQUIRES_VOCABULARY: { reads: "to uses the vocabulary from (recommended)", gating: false, symmetric: false },
  SAME_CONCEPT_AT_HIGHER_LEVEL: { reads: "to revisits from at a higher level", gating: false, symmetric: false },
  CROSS_CURRICULAR: { reads: "from (one subject) connects to to (another subject); optional", gating: false, symmetric: true },
  COMMON_MISCONCEPTION_LINK: { reads: "a misconception about from commonly affects to", gating: false, symmetric: true },
  CAUSES: { reads: "from causes to (historical/natural causality; never gates)", gating: false, symmetric: false },
  CONTRIBUTES_TO: { reads: "from contributes to to (never gates)", gating: false, symmetric: false },
} as const;
export type EdgeType = keyof typeof EDGE_TYPES;

export type SourceType = "official" | "inferred" | "expert-authored";
export type ReviewStatus = "awaiting-review" | "reviewed" | "legacy-imported" | "flagged" | "rejected";

export interface Provenance {
  sourceType: SourceType;
  sourceIds: string[];
  method?: string | undefined;
  author?: string | undefined;
  /** Author judgment in [0,1]; NOT a calibrated probability. */
  confidence: number;
  reviewStatus: ReviewStatus;
}

export interface Edge {
  id: string;
  from: string;
  to: string;
  type: EdgeType;
  /** Author estimate in [0,1] of how strongly `to` depends on/relates to `from`. */
  strength: number;
  rationale: string;
  provenance: Provenance;
  legacy?: unknown | undefined;
}

export interface AssessmentItem {
  id: string;
  prompt: string;
  answerGuidance: string;
  successCriteria: string[];
}

export interface AtlasNode {
  id: string;
  name: string;
  aliases?: string[] | undefined;
  description: string;
  subject: string;
  domain: string;
  domainLabel?: string | undefined;
  type: NodeType;
  /** Grade associations (where the node appears), NOT mastery expectations. */
  grades: number[];
  course?: string | undefined;
  progressionFamily?: string | undefined;
  introducedGrade?: number | undefined;
  /** Only set when a source says so; never inferred from grade. */
  masteryExpectedGrade?: number | undefined;
  estimates?: { difficulty?: number; importance?: number; minutes?: number; label: "author estimate" } | undefined;
  misconceptions?: string[] | undefined;
  examples?: { prompt: string; answer?: string; origin?: string }[] | undefined;
  assessment?: AssessmentItem[] | undefined;
  teachingIdeas?: string[] | undefined;
  whyItMatters?: string | undefined;
  sources?: { statementId: string; url?: string }[] | undefined;
  safetyNote?: string | undefined;
  culturalGuidance?: string | undefined;
  legacyPracticeUrl?: string | undefined;
  legacy?: unknown | undefined;
}

export type StatementKind = "BIG_IDEA" | "CURRICULAR_COMPETENCY" | "CONTENT";
export interface CurriculumStatement {
  id: string;
  sourceId: string;
  subject?: string | undefined;
  grade: number;
  course?: string | undefined;
  kind: StatementKind;
  locator: string;
  category?: string | null | undefined;
  /** Full official wording — only where redistribution is permitted (legacy MathMap content standards). */
  officialText?: string | undefined;
  /** Short verbatim excerpt within a documented word budget. */
  officialExcerpt?: string | undefined;
  elaborationExcerpt?: string | null | undefined;
  /** Original VLC-authored paraphrase (never official wording). */
  paraphrase?: string | undefined;
  textStatus?: "official-text" | "authored-paraphrase" | "short-official-excerpt+authored-paraphrase" | undefined;
  url?: string | undefined;
}

export interface Alignment {
  statementId: string;
  nodeId: string;
  precision: "exact" | "partial" | "supporting";
  reviewStatus: ReviewStatus;
  note?: string | undefined;
}

export interface Source {
  id: string;
  title: string;
  publisher: string;
  url: string;
  official: boolean;
  fetched: string;
  reviewed: string;
}

export interface SubjectPack {
  schemaVersion: number;
  id: string;
  subject: string;
  title: string;
  sources: Source[];
  nodes: AtlasNode[];
  statements: CurriculumStatement[];
  alignments: Alignment[];
  edges: Edge[];
  meta?: Record<string, unknown> | undefined;
  coverage?: Record<string, unknown> | undefined;
}

export interface SubjectInfo {
  id: string;
  label: string;
  domains: Record<string, string>;
  grades: number[];
  defaultNode: string;
  defaultDomain?: string | undefined;
  lenses: { id: string; label: string }[];
}
