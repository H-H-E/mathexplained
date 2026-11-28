import { z } from 'zod';
import { authenticatePublisher } from '../../../../lib/publishing/oidc';
import { reportPublication } from '../../../../lib/publishing/queue';
import { readBoundedJson } from '../../../../lib/generation/auth';
import { errorResponse, ServiceError } from '../../../../lib/generation/errors';
import { jobForClient, readJob, loadArtifact } from '../../../../lib/generation/jobs';
import { LessonSchema } from '../../../../lib/generation/lesson-adapter';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const Report = z.object({ jobId: z.string().regex(/^job_[a-f0-9]{28}$/), claimId: z.string().uuid(), draftHash: z.string().regex(/^[a-f0-9]{64}$/),
  publication: z.object({ branch: z.string(), pullRequestUrl: z.string().url(), pullRequestNumber: z.number().int().positive(), commitSha: z.string().regex(/^[a-f0-9]{40}$/), permanentUrl: z.string().url() }).strict().optional(),
  errorCode: z.string().regex(/^[a-z0-9_-]{1,80}$/i).optional() }).strict();
export async function POST(request: Request) {
  try {
    const worker = await authenticatePublisher(request);
    const parsed = Report.safeParse(await readBoundedJson(request, 6000));
    if (!parsed.success || (!parsed.data.publication && !parsed.data.errorCode)) throw new ServiceError('invalid_report', 'Report the created pull request or a bounded error code.');
    if (parsed.data.publication) {
      const existing = await readJob(parsed.data.jobId);
      const lesson = LessonSchema.parse(await loadArtifact(existing?.artifacts.lesson));
      const expectedUrl = new URL(lesson.route, process.env.NEXT_PUBLIC_SITE_URL ?? new URL(request.url).origin).toString();
      if (parsed.data.publication.permanentUrl !== expectedUrl) throw new ServiceError('invalid_publication_url', 'The reported URL is not the approved lesson’s permanent route.');
    }
    const job = await reportPublication({ ...parsed.data, worker });
    return Response.json({ job: jobForClient(job) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return errorResponse(error); }
}
