import { requireAdministrator } from '../../../../../lib/generation/auth';
import { errorResponse, ServiceError } from '../../../../../lib/generation/errors';
import { readJob, loadArtifact } from '../../../../../lib/generation/jobs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    requireAdministrator(request);
    const job = await readJob((await context.params).id);
    const lesson = job ? await loadArtifact(job.artifacts.lesson) : null;
    if (!lesson) throw new ServiceError('draft_pending', 'No draft is available for this job yet.', 404);
    return Response.json(lesson, { headers: { 'Cache-Control': 'private, no-store', 'Content-Disposition': `attachment; filename="${job!.id}.json"` } });
  } catch (error) { return errorResponse(error); }
}
