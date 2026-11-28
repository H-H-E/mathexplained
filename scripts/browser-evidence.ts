import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { LessonSchema, type Lesson } from '../lib/content/schema';
import { hashValue } from '../lib/curriculum/ingest';
import type { UnitEvidence } from '../lib/curriculum/types';
import { validateLesson } from '../lib/mathematics/checks';
import { browserBuildFingerprint, fingerprintPaths, qualifyBrowserEvidence } from '../lib/curriculum/browser-fingerprint';
import { sceneKinds } from '../lib/scenes/specs';

interface PlaywrightTest { results: { status: string }[]; expectedStatus: string }
interface Spec { title: string; ok: boolean; tests: PlaywrightTest[] }
interface Suite { specs?: Spec[]; suites?: Suite[] }
interface BrowserInputs { schemaVersion: number; sourceCommit: string; buildFingerprint: string; screenshotsEnabled: boolean; capturedAt: string; baseUrl: string; lessons: { id: string; route: string; contentHash: string }[] }
const root = process.cwd();
const mathOnly = process.argv.includes('--math-only');
const json = async <T>(file: string): Promise<T> => JSON.parse(await readFile(path.join(root, file), 'utf8')) as T;
const snapshot = await json<{ commit: string }>('content/source/snapshot.json');
const filenames = (await readdir(path.join(root, 'content/lessons'))).filter((name) => name.endsWith('.json')).sort();
const lessons: Lesson[] = await Promise.all(filenames.map(async (name) => LessonSchema.parse(await json(`content/lessons/${name}`))));
let previous: { schemaVersion: number; units: UnitEvidence[] } = { schemaVersion: 1, units: [] };
try { previous = await json('content/verification.json'); } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
if (previous.schemaVersion !== 1) throw new Error('Unsupported verification evidence version');
const buildFingerprint = await browserBuildFingerprint(root);
const captures = await fingerprintPaths(root, ['test-results/screenshots']);
const previousById = new Map(qualifyBrowserEvidence(previous.units, buildFingerprint, captures.files.length ? captures.hash : undefined).map((unit) => [unit.lessonId, unit]));
let browserInputs: BrowserInputs | undefined;
let specs: Spec[] = [];
if (!mathOnly) {
  const results = await json<{ suites: Suite[]; errors: unknown[]; stats?: { unexpected: number; flaky: number; skipped: number } }>('test-results/browser-results.json');
  browserInputs = await json<BrowserInputs>('test-results/browser-inputs.json');
  if (browserInputs.schemaVersion !== 1 || browserInputs.sourceCommit !== snapshot.commit) throw new Error('Browser evidence was captured against a different curriculum snapshot. Run the full suite again.');
  if (browserInputs.buildFingerprint !== buildFingerprint) throw new Error('HTML, styles, runtime, or page implementation changed after browser testing. Run the full suite again.');
  if (!browserInputs.screenshotsEnabled) throw new Error('Browser evidence requires CAPTURE_SCREENSHOTS=1.');
  for (const kind of sceneKinds) for (const viewport of ['desktop', 'tablet', 'mobile']) if (!captures.files.includes(`test-results/screenshots/${kind}-${viewport}.png`)) throw new Error(`Missing required screenshot: ${kind}/${viewport}`);
  for (const route of ['home','topics','curriculum','generate','admin']) for (const width of [1440,768,390]) if (!captures.files.includes(`test-results/screenshots/navigation-${route}-${width}.png`)) throw new Error(`Missing navigation screenshot: ${route}/${width}`);
  function walk(suite: Suite) { specs.push(...(suite.specs ?? [])); for (const child of suite.suites ?? []) walk(child); }
  for (const suite of results.suites) walk(suite);
  if (!specs.length || results.errors.length || results.stats?.unexpected || results.stats?.flaky || results.stats?.skipped) throw new Error('Browser suite is incomplete or failed. No passing browser evidence will be recorded.');
  for (const spec of specs) {
    if (!spec.ok || !spec.tests.length || spec.tests.some((t) => t.expectedStatus !== 'passed' || t.results.at(-1)?.status !== 'passed')) throw new Error(`Browser check did not pass: ${spec.title}`);
  }
  const scope = ['coverage includes a real lesson for all 16 mathematical models', 'all internal lesson links and shared assets resolve', 'privileged generation and publishing reject anonymous writes', 'library search, grade selection, empty results and direct lesson navigation work', 'an existing explanation is found through the public request form', ...sceneKinds.flatMap(kind => ['desktop','tablet','mobile'].map(viewport => `accessibility:${kind}:${viewport}`)), ...['/','/topics/','/curriculum/','/generate/','/admin/'].map(route => `navigation accessibility and reflow ${route}`)];
  for (const name of scope) if (!specs.some((s) => s.title === name)) throw new Error(`Required browser suite check is missing: ${name}`);
  if (!specs.some(s => s.title === 'homepage grade filters include lessons outside the featured set')) throw new Error('Missing homepage full-catalog grade regression check.');
  if (!specs.some(s => s.title === 'intentional new versions advance the matching revision while ordinary requests reuse revision one')) throw new Error('Missing mocked revision and idempotent-reuse browser check.');
}
const units: UnitEvidence[] = [];
for (const lesson of lessons) {
  const contentHash = hashValue(lesson), old = previousById.get(lesson.id), matching = old?.contentHash === contentHash && (!old.sourceCommit || old.sourceCommit === snapshot.commit) ? old : undefined;
  const report = validateLesson(lesson);
  const unit: UnitEvidence = {
    lessonId: lesson.id, sourceCommit: snapshot.commit, contentHash,
    mathematical: { status: report.status, checks: report.checksRun, validatorVersion: 'deterministic-expression-v1', checkedAt: new Date().toISOString() },
    ...(matching?.browser ? { browser: matching.browser } : {}),
    ...(matching?.publication ? { publication: matching.publication } : {}),
  };
  if (!mathOnly) {
    const captured = browserInputs!.lessons.find((l) => l.id === lesson.id);
    if (captured?.contentHash !== contentHash || captured.route !== lesson.route) throw new Error(`Lesson changed after the browser run: ${lesson.id}`);
    for (const category of ['functional', 'nojs']) if (!specs.some((s) => s.title === `lesson:${lesson.id}:${category}`)) throw new Error(`Missing ${category} check for ${lesson.id}`);
    unit.browser = { status: 'passed', checkedAt: new Date().toISOString(), reportPath: 'test-results/browser-results.json', buildFingerprint, screenshotFingerprint: captures.hash, reportHash: createHash('sha256').update(await readFile(path.join(root, 'test-results/browser-results.json'))).digest('hex') };
  }
  units.push(unit);
}
if (units.some((unit) => unit.mathematical?.status === 'failed')) throw new Error('One or more lessons failed mathematical verification; evidence was not promoted.');
await mkdir(path.join(root, 'content'), { recursive: true });
const output = path.join(root, 'content/verification.json'), temporary = `${output}.${process.pid}.tmp`;
await writeFile(temporary, JSON.stringify({ schemaVersion: 1, units }, null, 2) + '\n', { flag: 'wx' });
await rename(temporary, output);
console.log(JSON.stringify({ lessons: units.length, mathematicallyValidated: units.filter((u) => u.mathematical?.status === 'passed').length, browserTested: units.filter((u) => u.browser?.status === 'passed').length, published: units.filter((u) => u.publication?.status === 'published').length, checks: units.reduce((total, unit) => total + (unit.mathematical?.checks ?? 0), 0), mode: mathOnly ? 'mathematics-only' : 'mathematics-and-browser', browserSpecs: specs.length }));
