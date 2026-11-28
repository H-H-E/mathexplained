import { authenticatePublisher } from '../../../../lib/publishing/oidc';
import { readBoundedJson } from '../../../../lib/generation/auth';
import { confirmPublication, jobForClient, readJob, loadArtifact } from '../../../../lib/generation/jobs';
import { LessonSchema, validateLesson } from '../../../../lib/generation/lesson-adapter';
import { escapeHtml } from '../../../../lib/rendering/escape';
import { errorResponse, ServiceError } from '../../../../lib/generation/errors';
import { hashValue } from '../../../../lib/curriculum/ingest';
import { artifactHash } from '../../../../lib/publishing/queue';
import { buildPublishedLesson } from '../../../../lib/publishing/lesson';

export const runtime = 'nodejs';
export const maxDuration = 30;
export const dynamic = 'force-dynamic';
export async function POST(request: Request) {
  try {
    await authenticatePublisher(request);
    const input = await readBoundedJson(request, 1000) as { jobId?: unknown };
    if (typeof input.jobId !== 'string') throw new ServiceError('invalid_request', 'Provide a publication job ID.');
    const job = await readJob(input.jobId);
    if (!job?.publication) throw new ServiceError('publication_missing', 'This job has no recorded pull request.', 404);
    if (job.state === 'published') return Response.json({ job: jobForClient(job) });
    const prResponse = await fetch(`https://api.github.com/repos/H-H-E/mathexplained/pulls/${job.publication.pullRequestNumber}`, {
      headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, cache: 'no-store', signal: AbortSignal.timeout(8000),
    });
    if (!prResponse.ok) throw new ServiceError('github_verification_pending', 'The pull request merge could not yet be verified.', 409);
    const pr = await prResponse.json() as { merged?: boolean; merged_at?: string; base?: { ref?: string }; head?: { ref?: string } };
    if (!pr.merged || !pr.merged_at || pr.base?.ref !== 'main' || pr.head?.ref !== job.publication.branch) throw new ServiceError('merge_pending', 'The approved pull request has not been merged into main.', 409);
    const lesson = LessonSchema.parse(await loadArtifact(job.artifacts.lesson));
    if (!job.approval || artifactHash(lesson) !== job.approval.draftHash) throw new ServiceError('draft_changed', 'The saved lesson no longer matches the approved draft.', 409);
    const validation = validateLesson(lesson);
    if (validation.status !== 'passed') throw new ServiceError('validation_failed', 'The approved draft no longer passes mathematical checks.', 422);
    const expectedContentHash = hashValue(buildPublishedLesson(lesson, job.approval.at, validation.checks.length));
    const expected = new URL(lesson.route, process.env.NEXT_PUBLIC_SITE_URL ?? new URL(request.url).origin);
    if (expected.protocol !== 'https:') throw new ServiceError('invalid_production_origin', 'Production must use HTTPS.', 503);
    const response = await fetch(expected, { cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(8000) });
    if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) throw new ServiceError('deployment_pending', 'The permanent lesson document is not live yet.', 409);
    const html = await response.text();
    if (!html.includes(lesson.id) || !html.includes(escapeHtml(lesson.title)) || !html.toLowerCase().includes('<!doctype html>')
      || !html.includes(`<meta name="math-lesson-content-hash" content="${expectedContentHash}">`)) throw new ServiceError('lesson_not_live', 'Production is not serving the exact approved lesson document yet.', 409);
    return Response.json({ job: jobForClient(await confirmPublication(job.id, pr.merged_at)) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return errorResponse(error); }
}
