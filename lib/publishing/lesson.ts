import { LessonSchema, type Lesson } from '../content/schema';

/** Keep the published validation stamp identical for delivery and production verification. */
export function buildPublishedLesson(lesson: Lesson, approvedAt: string, checksRun: number): Lesson {
  return LessonSchema.parse({ ...lesson, validation: { status: 'passed', checksRun,
    reviewedBy: `Authenticated administrator; approval ${approvedAt}`,
    notes: ['Deterministic numerical checks passed. Computational checks do not independently verify every prose claim.', 'Administrator reviewed this immutable draft. Publication CI must verify the browser experience.'] } });
}
