import { after } from 'next/server';
import { z } from 'zod';
import { readBoundedJson, requireAdministrator } from '../../../lib/generation/auth';
import { generationConfig, requireGenerationConfiguration } from '../../../lib/generation/config';
import { errorResponse, ServiceError } from '../../../lib/generation/errors';
import { enqueue, jobForClient } from '../../../lib/generation/jobs';
import { conceptCandidates, existingLessons, getConcept, manifest } from '../../../lib/generation/lesson-adapter';
import { runJob } from '../../../lib/generation/pipeline';

export const runtime = 'nodejs';
export const maxDuration = 300;
export const dynamic = 'force-dynamic';
const Input = z.object({ prompt: z.string().trim().min(4).max(2000), conceptId: z.string().max(100).optional(), force: z.boolean().optional(), revision: z.number().int().min(1).max(100).default(1) }).strict();

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get('q')?.slice(0, 2000) ?? '';
  return Response.json({ lessons: await existingLessons(query), concepts: conceptCandidates(query).map(concept => ({ id: concept.id, title: concept.title, grades: concept.grades, courseId: concept.courseId })) });
}

export async function POST(request: Request) {
  try {
    const input = Input.safeParse(await readBoundedJson(request));
    if (!input.success) throw new ServiceError('invalid_request', 'Provide a mathematical question (4–2000 characters), an optional curriculum concept, and a positive revision number.');
    if (!input.data.force) {
      const lessons = await existingLessons(input.data.prompt, input.data.conceptId);
      if (lessons.length) return Response.json({ kind: 'existing', lessons: lessons.map(lesson => ({ id: lesson.id, title: lesson.title, route: lesson.route, grades: lesson.grades })) });
    }
    requireAdministrator(request, true);
    requireGenerationConfiguration();
    if (!input.data.conceptId) {
      const candidates = conceptCandidates(input.data.prompt);
      return Response.json({ kind: 'choose-concept', concepts: candidates.map(concept => ({ id: concept.id, title: concept.title, grades: concept.grades, courseId: concept.courseId })),
        message: candidates.length ? 'Choose the curriculum concept and course for this new explanation.' : 'Choose a source concept from the curriculum browser to keep the lesson correctly mapped.' }, { status: 200 });
    }
    const concept = getConcept(input.data.conceptId);
    const result = await enqueue({ prompt: input.data.prompt, conceptId: concept.id, revision: input.data.revision,
      sourceCommit: manifest.source.commit, pipelineVersion: generationConfig().pipelineVersion });
    if (result.created || result.job.state === 'queued') after(async () => { await runJob(result.job.id).catch(() => undefined); });
    return Response.json({ kind: 'job', created: result.created, job: jobForClient(result.job),
      statusUrl: `/api/jobs/${result.job.id}`, previewUrl: `/api/jobs/${result.job.id}/preview` }, { status: result.created ? 202 : 200, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return errorResponse(error); }
}
