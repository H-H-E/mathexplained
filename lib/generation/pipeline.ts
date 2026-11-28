import { z } from 'zod';
import { structuredCall } from '../gateway/client';
import { generationConfig, requireGenerationConfiguration } from './config';
import { ServiceError, logGenerationFailure } from './errors';
import { acquireJob, checkpoint, failJob, loadArtifact, readJob, saveArtifact, type GenerationJob } from './jobs';
import { LessonSchema, sceneKinds, parameterSpecs, getConcept, normalizeGeneratedLesson, renderLessonHtml, sceneGuide, checkGuide, validateLesson, lessonCoordinates, manifest, type Lesson } from './lesson-adapter';

export const BlueprintSchema = z.object({
  supported: z.boolean(),
  supportReason: z.string().min(10).max(1000),
  title: z.string().min(3).max(120),
  sceneKind: z.enum(sceneKinds),
  objectives: z.array(z.string().min(10).max(350)).min(1).max(4),
  teachingSequence: z.array(z.string().min(10).max(500)).min(3).max(7),
  mathematicalConstraints: z.array(z.string().min(5).max(350)).min(1).max(8),
  misconceptions: z.array(z.string().min(10).max(400)).min(1).max(4),
}).strict();
export type Blueprint = z.infer<typeof BlueprintSchema>;

export const ReviewSchema = z.object({
  recommendation: z.enum(['ready-for-human-review', 'revise']),
  issues: z.array(z.object({ severity: z.enum(['critical', 'major', 'minor']), location: z.string().min(1).max(150), detail: z.string().min(10).max(1000) }).strict()).max(20),
  curriculumScope: z.string().min(10).max(1000),
  visualConsistency: z.string().min(10).max(1000),
  limitations: z.string().min(10).max(1000),
}).strict();
export type EditorialReview = z.infer<typeof ReviewSchema>;

function sourceContext(job: GenerationJob): string {
  const concept = getConcept(job.input.conceptId);
  return JSON.stringify({
    request: job.input.prompt,
    curriculum: { id: concept.id, title: concept.title, aliases: concept.aliases, domain: concept.domainLabel,
      grades: concept.grades, courseId: concept.courseId, prerequisites: concept.prerequisites,
      recommendedPreparation: concept.recommendedPreparation, sourceReferences: concept.sourceReferences.slice(0, 6) },
    sourceCommit: job.input.sourceCommit,
  });
}

export async function runJob(id: string): Promise<GenerationJob | null> {
  requireGenerationConfiguration();
  let ownership: Awaited<ReturnType<typeof acquireJob>>;
  try { ownership = await acquireJob(id); }
  catch (error) {
    if (error instanceof ServiceError && error.status === 409
      && ['job_running', 'worker_busy', 'job_terminal', 'review_required'].includes(error.code)) return readJob(id);
    throw error;
  }
  let { job } = ownership;
  const { token } = ownership;
  const config = generationConfig();
  try {
    if (job.input.sourceCommit !== manifest.source.commit || job.input.pipelineVersion !== config.pipelineVersion) {
      return checkpoint(id, token, 'needs-review', 'The source snapshot or generation pipeline changed after this job was created. Start a revised request against the current version.');
    }
    const concept = getConcept(job.input.conceptId);
    let blueprint = await loadArtifact<Blueprint>(job.artifacts.blueprint);
    if (!blueprint) {
      blueprint = await structuredCall({ jobId: id, leaseToken: token, task: 'decomposition-and-visual-plan', model: config.planModel,
        schema: BlueprintSchema, maxOutputTokens: 1800,
        prompt: `Plan one focused conceptual lesson, preserving the source course scope and prerequisites. A broad source node may need a smaller instructional unit. Never invent a curriculum requirement. Match the visual scene honestly.\n${sceneGuide}\nSource and learner request:\n${sourceContext(job)}` });
      const path = await saveArtifact(id, job.attempts, 'blueprint', blueprint);
      job = await checkpoint(id, token, 'drafting', 'Instructional decomposition and visualization plan saved.', { blueprint: path });
    }
    if (!blueprint.supported) {
      return checkpoint(id, token, 'needs-review', `This request needs an additional visual model: ${blueprint.supportReason.slice(0, 700)}`);
    }
    let lesson = await loadArtifact<Lesson>(job.artifacts.lesson);
    if (!lesson) {
      const coordinates = lessonCoordinates(job, concept);
      const draft = await structuredCall({ jobId: id, leaseToken: token, task: 'lesson-practice-and-misconceptions', model: config.draftModel,
        schema: LessonSchema,
        prompt: `Author a complete original lesson using this blueprint. Use concise but complete instructional prose. Reveal why each step is valid. Include at least one worked example and exactly three graduated practice questions. Keep all executable mathematics in the supported check grammar. Use plain text or Unicode notation, never HTML, Markdown code fences, TeX commands, JavaScript or URLs in prose. Do not confuse suggested preparation with mandatory prerequisites. Do not invent source citations. validation.status must be pending.\n${sceneGuide}\n${checkGuide}\nChosen blueprint:\n${JSON.stringify(blueprint)}\nScene parameter constraints (include every parameter and obey each range and step):\n${JSON.stringify(parameterSpecs[blueprint.sceneKind])}\nFixed coordinates:\n${JSON.stringify(coordinates)}\nSource and learner request:\n${sourceContext(job)}` });
      lesson = normalizeGeneratedLesson(draft, job, concept);
      if (lesson.scene.kind !== blueprint.sceneKind) throw new ServiceError('scene_plan_mismatch', 'The drafted scene does not match its saved instructional plan.', 422);
      const path = await saveArtifact(id, job.attempts, 'lesson', lesson);
      job = await checkpoint(id, token, 'validating', 'Strict lesson schema, source mappings and bounded visualization data saved.', { lesson: path });
    }
    const validation = validateLesson(lesson);
    const validationPath = await saveArtifact(id, job.attempts, 'validation', validation);
    job = await checkpoint(id, token, 'validating', 'Deterministic mathematical checks executed independently of the drafting model.', { validation: validationPath });
    let review = await loadArtifact<EditorialReview>(job.artifacts.review);
    if (!review) {
      review = await structuredCall({ jobId: id, leaseToken: token, task: 'mathematical-and-editorial-review', model: config.reviewModel,
        schema: ReviewSchema, maxOutputTokens: 2200,
        prompt: `Critically review this lesson. Check every number and explanation, source-course scope, mathematical domain, numerical rounding, wording, misconceptions, and whether the stated model matches the actual primitive. Pay particular attention to check expressions that do not verify their displayed problem. Identify every discrepancy; never claim independent proof from a model opinion. This review alone cannot publish anything.\n${sceneGuide}\n${checkGuide}\nSource context:\n${sourceContext(job)}\nLesson:\n${JSON.stringify(lesson)}` });
      const reviewPath = await saveArtifact(id, job.attempts, 'review', review);
      job = await checkpoint(id, token, 'rendering', 'Editorial model review saved separately from deterministic evidence.', { review: reviewPath });
    }
    const html = renderLessonHtml(lesson, { preview: true });
    if (!html.toLowerCase().includes('<!doctype html>') || !html.includes('<title>') || !html.includes('lesson-data') || html.length < 1000) throw new ServiceError('preview_render_failed', 'The lesson preview did not produce a complete HTML document.', 422);
    const previewPath = await saveArtifact(id, job.attempts, 'preview', { html });
    job = await checkpoint(id, token, 'testing', 'A real HTML preview was rendered. Browser verification runs in the publication pull request.', { preview: previewPath });
    const issues = review.issues.filter(issue => issue.severity !== 'minor').length;
    return checkpoint(id, token, 'needs-review', validation.status === 'passed' && review.recommendation === 'ready-for-human-review'
      ? 'Computational checks passed. Review the rendered lesson, reasoning and curriculum scope before approving a publication pull request.'
      : `Draft needs attention: computational status ${validation.status}; ${issues} major or critical editorial issues. Publication remains blocked until these are resolved.`);
  } catch (error) {
    logGenerationFailure(id, error, 'execution');
    const code = error instanceof ServiceError ? error.code : 'pipeline_error';
    try { await failJob(id, token, code); }
    catch (checkpointError) { logGenerationFailure(id, checkpointError, 'failure-checkpoint'); }
    return readJob(id);
  }
}

export async function runJobInBackground(id: string): Promise<void> {
  try { await runJob(id); }
  catch (error) { logGenerationFailure(id, error, 'background'); }
}
