import { readBoundedJson, requireAdministrator } from '../../../../../lib/generation/auth';
import { errorResponse, ServiceError } from '../../../../../lib/generation/errors';
import { readJob, loadArtifact, jobForClient } from '../../../../../lib/generation/jobs';
import { LessonSchema, validateLesson } from '../../../../../lib/generation/lesson-adapter';
import type { EditorialReview } from '../../../../../lib/generation/pipeline';
import { approvePublication, artifactHash } from '../../../../../lib/publishing/queue';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    requireAdministrator(request, true);
    if (process.env.PUBLISHING_WORKFLOW_ENABLED !== 'true') throw new ServiceError('publisher_disabled', 'Configure the GitHub Actions publication workflow before approving a draft.', 503);
    const body = await readBoundedJson(request, 4000) as { approve?: unknown; reviewNote?: unknown };
    if (body.approve !== true || typeof body.reviewNote !== 'string') throw new ServiceError('approval_required', 'Confirm approval and record your mathematical and pedagogical review.');
    const job = await readJob((await context.params).id);
    if (!job) throw new ServiceError('job_not_found', 'That generation job does not exist.', 404);
    const parsed = LessonSchema.safeParse(await loadArtifact(job.artifacts.lesson));
    if (!parsed.success) throw new ServiceError('invalid_draft', 'The draft does not satisfy the lesson schema.', 422);
    const validation = validateLesson(parsed.data);
    if (validation.status !== 'passed') throw new ServiceError('validation_failed', 'Deterministic mathematical checks must pass before publication.', 422);
    const review = await loadArtifact<EditorialReview>(job.artifacts.review);
    if (!review || review.recommendation !== 'ready-for-human-review' || review.issues.some(issue => issue.severity === 'critical' || issue.severity === 'major')) {
      throw new ServiceError('editorial_issues', 'Resolve the recorded mathematical or editorial issues in a revised draft before publication.', 422);
    }
    const approved = await approvePublication(job.id, artifactHash(parsed.data), body.reviewNote);
    return Response.json({ job: jobForClient(approved), message: 'This exact draft is queued for a GitHub pull request. Production publication follows passing CI and a reviewed merge.' }, { status: 202 });
  } catch (error) { return errorResponse(error); }
}
