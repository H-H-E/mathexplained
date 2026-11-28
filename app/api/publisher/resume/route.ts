import { after } from 'next/server';
import { authenticatePublisher } from '../../../../lib/publishing/oidc';
import { listJobs, canAutomaticallyResumeJob } from '../../../../lib/generation/jobs';
import { configurationStatus } from '../../../../lib/generation/config';
import { runJobInBackground } from '../../../../lib/generation/pipeline';
import { errorResponse } from '../../../../lib/generation/errors';

export const runtime = 'nodejs';
export const maxDuration = 300;
export const dynamic = 'force-dynamic';
export async function POST(request: Request) {
  try {
    await authenticatePublisher(request);
    if (!configurationStatus().ready) return Response.json({ resumed: null, reason: 'generation_not_configured' });
    const jobs = await listJobs();
    const job = jobs.reverse().find(value => canAutomaticallyResumeJob(value));
    if (job) after(() => runJobInBackground(job.id));
    return Response.json({ resumed: job?.id ?? null }, { status: job ? 202 : 200, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return errorResponse(error); }
}
