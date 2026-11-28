import manifestJson from '../../content/manifest.json';
import { getLessons } from '../content/catalog';
import { LessonSchema, parameterSpecs, sceneKinds, type Lesson } from '../content/schema';
import type { CurriculumManifest, ManifestConcept } from '../curriculum/types';
import { validateLesson } from '../mathematics/checks';
import { renderLessonHtml } from '../rendering/lesson-html';
import { ServiceError } from './errors';
import type { GenerationJob } from './jobs';

export const manifest = manifestJson as unknown as CurriculumManifest;
export { LessonSchema, parameterSpecs, sceneKinds, validateLesson, renderLessonHtml };
export type { Lesson, ManifestConcept };

const stopWords = new Set(['a', 'an', 'the', 'to', 'of', 'in', 'on', 'is', 'are', 'be', 'and', 'or', 'for', 'me', 'why', 'how', 'do', 'does', 'make', 'explain', 'show', 'visually', 'interactive', 'lesson', 'lessons', 'generate', 'about', 'every', 'missing', 'grade']);
const synonyms: Record<string, string> = {
  multiply: 'multiplication', multiplying: 'multiplication', times: 'multiplication', divided: 'division', divide: 'division',
  adding: 'addition', add: 'addition', subtract: 'subtraction', minus: 'subtraction',
  fractions: 'fraction', equivalent: 'equivalence', ratios: 'ratio', decimals: 'decimal', derivatives: 'derivative', integrals: 'integral',
  quadratics: 'quadratic', equations: 'equation', probabilities: 'probability', logarithms: 'logarithm', negatives: 'negative',
};
function words(value: string): string[] {
  return value.toLowerCase().normalize('NFKC').replace(/[^a-z0-9\s-]/g, ' ').split(/[\s-]+/).filter(word => word && !stopWords.has(word)).map(word => synonyms[word] ?? word);
}

export function matchScore(query: string, target: string): number {
  const requestWords = [...new Set(words(query))];
  const targetWords = new Set(words(target));
  if (!requestWords.length) return 0;
  const matches = requestWords.filter(word => targetWords.has(word)).length;
  const phrase = query.toLowerCase().includes(target.toLowerCase()) || target.toLowerCase().includes(query.toLowerCase());
  return matches / requestWords.length + matches * 0.12 + (phrase ? 0.5 : 0);
}

export function conceptCandidates(prompt: string): ManifestConcept[] {
  return manifest.concepts.map(concept => ({ concept, score: matchScore(prompt, [concept.title, ...concept.aliases].join(' ')) }))
    .filter(value => value.score > 0).sort((a, b) => b.score - a.score).slice(0, 8).map(value => value.concept);
}

export async function existingLessons(prompt: string, conceptId?: string): Promise<Lesson[]> {
  const lessons = await getLessons();
  return lessons.filter(lesson => lesson.validation.status === 'passed').map(lesson => ({ lesson, score: matchScore(prompt, lesson.title) }))
    .filter(value => conceptId ? value.lesson.sourceConceptIds.includes(conceptId) : value.score >= 0.8)
    .sort((a, b) => b.score - a.score).slice(0, 5).map(value => value.lesson);
}

export function getConcept(id: string): ManifestConcept {
  const concept = manifest.concepts.find(value => value.id === id);
  if (!concept) throw new ServiceError('unknown_concept', 'Choose a concept from the ingested curriculum.');
  return concept;
}

export function slug(value: string): string {
  return value.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 72) || 'mathematics';
}

export function lessonCoordinates(job: GenerationJob, concept: ManifestConcept) {
  const grade = concept.grades.length ? Math.min(...concept.grades) : 12;
  const id = `${slug(concept.title)}-${job.id.slice(-8)}`;
  return { id, route: `/lessons/${grade === 0 ? 'k' : `grade-${grade}`}/${slug(concept.domain)}/${id}/`, grades: concept.grades.length ? concept.grades : [12] };
}

export function normalizeGeneratedLesson(input: unknown, job: GenerationJob, concept: ManifestConcept): Lesson {
  const draft = LessonSchema.parse(input);
  const references = concept.sourceReferences.map(reference => ({ title: reference.sourceTitle, url: reference.url }));
  const unique = [...new Map(references.map(reference => [reference.url, reference])).values()].slice(0, 12);
  const coordinates = lessonCoordinates(job, concept);
  const knownLessonIds = new Set(getLessons().map(lesson => lesson.id));
  return LessonSchema.parse({
    ...draft, ...coordinates, schemaVersion: 1, sourceConceptIds: [concept.id], domain: concept.domainLabel || concept.domain,
    sourceReferences: unique.length ? unique : [{ title: 'Curriculum Atlas source snapshot', url: `https://github.com/H-H-E/curriculum-atlas/tree/${job.input.sourceCommit}` }],
    connections: draft.connections.filter(id => knownLessonIds.has(id)),
    validation: { status: 'pending', notes: ['AI-authored draft. Deterministic checks, browser checks and human review are distinct publication gates.'] },
  });
}

export const sceneGuide = `Supported mathematical scenes (do not claim a scene shows a different relationship):
counters: two collections of zero to twenty counters, for cardinality and comparison.
base-ten: hundreds, tens and ones for an integer from zero to 999.
array: rows times columns, whole numbers one to twelve, a rectangular multiplication array.
number-line: start plus signed change; number line addition/subtraction with start and change between -10 and 10.
fraction-bars: proper fraction numerator/denominator and the equal fraction after subdividing each part by scale; numerator must be <= denominator.
ratio: positive a:b scaled by a positive integer, preserving ratio.
balance: solve coefficient*x + constant = target, coefficient strictly positive.
coordinate-line: graph y = slope*x + intercept.
quadratic: graph y = a*(x-h)^2+k; a=0 is explicitly a degenerate constant case.
right-triangle: perpendicular legs a,b and hypotenuse sqrt(a^2+b^2); Pythagorean area relationship.
unit-circle: degree-angle around a radius-one circle; coordinates cos(theta),sin(theta), radians = angle*pi/180.
distribution: binomial probabilities for n independent Bernoulli trials with common success probability p.
statistics: exactly five numerical observations, mean, median and spread.
compound-interest: annual discrete compounding P*(1+r/100)^years; no fees, deposits or inflation.
derivative: f(x)=x^2, secant slope between x and x+h, h>0 approaches zero; tangent slope 2*x.
riemann: right-endpoint rectangles for f(x)=x^2 on [0,b], n equal intervals; exact integral b^3/3.
If none of these can truthfully illustrate the requested concept, set supported=false in the blueprint and explain the missing scene. Do not mislabel an unrelated diagram.`;

export const checkGuide = `All worked examples and practice questions require independent numeric checks.
The evaluator accepts only decimal numbers, variables in identity samples, + - * / ^, parentheses, constants pi and e, unary functions sqrt,abs,sin,cos,tan,ln,log10,exp,floor,ceil,factorcount and binary functions gcd,lcm,choose.
Use explicit multiplication (2*x, not 2x). sin/cos/tan use radians. No factorial symbols, comparisons, equality signs or code in expressions; use choose(n,k) for binomial coefficients.
A numeric check has {kind:'numeric',expression:'...',expected:number,tolerance?:number}. An identity check has {kind:'identity',left:'...',right:'...',samples:[{x:...}],tolerance?:number}; samples are checks, not proof.
Each practice answer must equal its first numeric check.expected, and the expression must compute the answer from the problem data. Never use the answer itself as a tautological check.
Practice tolerance defaults to 1e-8; use an explicit rounding instruction for rounded answers. Give warmup, apply, and challenge questions. Avoid proof claims that sampling cannot establish.`;
