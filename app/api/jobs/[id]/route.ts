import { after } from 'next/server';
import { requireAdministrator, readBoundedJson } from '../../../../lib/generation/auth';
import { errorResponse, ServiceError } from '../../../../lib/generation/errors';
import { readJob, jobForClient, cancelJob, loadArtifact } from '../../../../lib/generation/jobs';
import { runJob } from '../../../../lib/generation/pipeline';

export const runtime = 'nodejs';
export const maxDuration = 300;
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  try {
    requireAdministrator(request);
    const job = await readJob((await context.params).id);
    if (!job) throw new ServiceError('job_not_found', 'That generation job does not exist.', 404);
    const [review, validation, blueprint] = await Promise.all([loadArtifact(job.artifacts.review), loadArtifact(job.artifacts.validation), loadArtifact(job.artifacts.blueprint)]);
    return Response.json({ job: jobForClient(job), review, validation, blueprint, previewUrl: job.artifacts.preview ? `/api/jobs/${job.id}/preview` : null }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return errorResponse(error); }
}
export async function POST(request: Request, context: Context) {
  try {
    requireAdministrator(request, true);
    const body = await readBoundedJson(request, 1000) as { action?: unknown };
    const id = (await context.params).id;
    const job = await readJob(id);
    if (!job) throw new ServiceError('job_not_found', 'That generation job does not exist.', 404);
    if (body.action === 'cancel') return Response.json({ job: jobForClient(await cancelJob(id)) });
    if (body.action !== 'resume') throw new ServiceError('invalid_action', 'Choose resume or cancel.');
    if (['published', 'cancelled', 'publishing', 'needs-review'].includes(job.state)) throw new ServiceError('job_terminal', 'This job is complete or awaiting review.', 409);
    after(async () => { await runJob(id).catch(() => undefined); });
    return Response.json({ job: jobForClient(job), message: 'Resumption scheduled from the last durable checkpoint.' }, { status: 202 });
  } catch (error) { return errorResponse(error); }
}
