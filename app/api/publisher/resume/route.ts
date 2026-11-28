import { after } from 'next/server';
import { authenticatePublisher } from '../../../../lib/publishing/oidc';
import { listJobs } from '../../../../lib/generation/jobs';
import { generationConfig, configurationStatus } from '../../../../lib/generation/config';
import { runJob } from '../../../../lib/generation/pipeline';
import { errorResponse } from '../../../../lib/generation/errors';

export const runtime = 'nodejs';
export const maxDuration = 300;
export const dynamic = 'force-dynamic';
export async function POST(request: Request) {
  try {
    await authenticatePublisher(request);
    if (!configurationStatus().ready) return Response.json({ resumed: null, reason: 'generation_not_configured' });
    const config = generationConfig();
    const jobs = await listJobs();
    const job = jobs.reverse().find(value => ['queued', 'researching', 'drafting', 'validating', 'rendering', 'testing', 'failed'].includes(value.state)
      && value.attempts < config.maxAttempts && (!value.lease || Date.parse(value.lease.expiresAt) < Date.now())
      && (!value.nextRetryAt || Date.parse(value.nextRetryAt) <= Date.now()));
    if (job) after(async () => { await runJob(job.id).catch(() => undefined); });
    return Response.json({ resumed: job?.id ?? null }, { status: job ? 202 : 200, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return errorResponse(error); }
}
