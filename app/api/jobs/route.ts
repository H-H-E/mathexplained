import { requireAdministrator } from '../../../lib/generation/auth';
import { errorResponse } from '../../../lib/generation/errors';
import { listJobs, jobForClient } from '../../../lib/generation/jobs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  try {
    requireAdministrator(request);
    return Response.json({ jobs: (await listJobs()).slice(0, 100).map(jobForClient) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return errorResponse(error); }
}
