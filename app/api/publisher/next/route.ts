import { authenticatePublisher } from '../../../../lib/publishing/oidc';
import { artifactHash, claimPublication } from '../../../../lib/publishing/queue';
import { loadArtifact } from '../../../../lib/generation/jobs';
import { errorResponse, ServiceError } from '../../../../lib/generation/errors';
import { LessonSchema, validateLesson } from '../../../../lib/generation/lesson-adapter';
import { buildPublishedLesson } from '../../../../lib/publishing/lesson';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function POST(request: Request) {
  try {
    const worker = await authenticatePublisher(request);
    const claimed = await claimPublication(worker);
    if (!claimed) return Response.json({ job: null }, { headers: { 'Cache-Control': 'no-store' } });
    const { job, claimId } = claimed;
    const lesson = LessonSchema.parse(await loadArtifact(job.artifacts.lesson));
    if (artifactHash(lesson) !== job.approval!.draftHash) throw new ServiceError('draft_changed', 'The draft changed after administrator approval.', 409);
    const validation = validateLesson(lesson);
    if (validation.status !== 'passed') throw new ServiceError('validation_failed', 'The approved draft no longer passes mathematical checks.', 422);
    const publishedLesson = buildPublishedLesson(lesson, job.approval!.at, validation.checks.length);
    const configuredOrigin = process.env.NEXT_PUBLIC_SITE_URL ?? new URL(request.url).origin;
    const permanentUrl = new URL(lesson.route, configuredOrigin).toString();
    const provenance = { schemaVersion: 1, jobId: job.id, pipelineVersion: job.input.pipelineVersion, sourceCommit: job.input.sourceCommit,
      sourceConceptIds: lesson.sourceConceptIds, draftHash: job.approval!.draftHash, approvedAt: job.approval!.at,
      reviewNote: job.approval!.reviewNote, mathematicalValidation: validation,
      gatewayCalls: job.calls ?? [], publishedLessonHash: artifactHash(publishedLesson), permanentUrl };
    return Response.json({ job: {
      id: job.id, claimId, draftHash: job.approval!.draftHash, branch: `lessons/${job.id}`, title: `Add reviewed lesson: ${lesson.title}`, permanentUrl,
      files: [
        { path: `content/lessons/${lesson.id}.json`, content: JSON.stringify(publishedLesson, null, 2) + '\n' },
        { path: `content/generation-jobs/${job.id}.json`, content: JSON.stringify(provenance, null, 2) + '\n' },
      ],
    } }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return errorResponse(error); }
}
