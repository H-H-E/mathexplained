import { authenticatePublisher } from '../../../../lib/publishing/oidc';
import { listJobs } from '../../../../lib/generation/jobs';
import { errorResponse } from '../../../../lib/generation/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  try {
    await authenticatePublisher(request);
    const jobs = (await listJobs()).filter(job => job.state === 'publishing' && job.publication).map(job => ({ id: job.id, publication: job.publication }));
    return Response.json({ jobs }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return errorResponse(error); }
}
