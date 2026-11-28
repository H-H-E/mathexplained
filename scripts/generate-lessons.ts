import { readFileSync } from 'node:fs';
import path from 'node:path';

try { process.loadEnvFile(path.resolve('.env.local')); } catch { /* Environment variables can be supplied by the calling process. */ }

const args = process.argv.slice(2);
const value = (flag: string) => { const index = args.indexOf(flag); return index >= 0 ? args[index + 1] : undefined; };
const has = (flag: string) => args.includes(flag);
const baseUrl = value('--base-url') ?? process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
const origin = new URL(baseUrl);
if (origin.protocol !== 'https:' && !(origin.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(origin.hostname))) throw new Error('Use HTTPS for a deployed generator. HTTP is allowed only on localhost.');
const token = process.env.ADMIN_TOKEN;

async function api(endpoint: string, body?: unknown) {
  if (!token) throw new Error('Set ADMIN_TOKEN securely in the environment or untracked .env.local. Do not put it in a command argument.');
  const response = await fetch(new URL(endpoint, origin), {
    method: body === undefined ? 'GET' : 'POST',
    headers: { Authorization: `Bearer ${token}`, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(30_000),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(`${response.status}: ${result.error?.message ?? 'The request failed.'}`);
  return result;
}

async function waitForJob(id: string) {
  let lastState = '';
  for (let poll = 0; poll < 100; poll++) {
    const result = await api(`/api/jobs/${id}`);
    const state = result.job.state as string;
    if (state !== lastState) { console.log(`${id}: ${state}`); lastState = state; }
    if (['needs-review', 'failed', 'cancelled', 'published', 'publishing'].includes(state)) {
      if (result.previewUrl) console.log(`Preview (administrator session required): ${new URL(result.previewUrl, origin)}`);
      for (const issue of result.validation?.issues ?? []) console.log(`Check: ${issue}`);
      if (state === 'failed') console.log(`Resume: npm run generate -- --resume ${id} --base-url ${origin.origin}`);
      return result;
    }
    await new Promise(resolve => setTimeout(resolve, 3000));
  }
  console.log(`The job is still saved. Check ${new URL(`/generate?job=${id}`, origin)} or resume it later.`);
}

async function submit(prompt: string, conceptId?: string) {
  const result = await api('/api/generate', { prompt, conceptId, force: has('--force'), revision: Number(value('--revision') ?? 1) });
  if (result.kind === 'existing') {
    for (const lesson of result.lessons) console.log(`Existing: ${lesson.title} — ${new URL(lesson.route, origin)}`);
    return;
  }
  if (result.kind === 'choose-concept') {
    console.log('Select the source concept and rerun with --concept ID:');
    for (const concept of result.concepts) console.log(`${concept.id} | ${concept.title} | grades ${concept.grades.join(', ')} | ${concept.courseId ?? ''}`);
    process.exitCode = 2;
    return;
  }
  console.log(`${result.created ? 'Queued' : 'Reused'} ${result.job.id}`);
  if (!has('--no-wait')) await waitForJob(result.job.id);
}

if (has('--help')) {
  console.log(`Math Explained durable generator

npm run generate -- --prompt "Explain equivalent fractions visually" --concept SOURCE_CONCEPT_ID
npm run generate -- --batch-grade 6 --domain ratio --limit 5 --dry-run
npm run generate -- --batch-grade 6 --domain ratio --limit 5
npm run generate -- --resume JOB_ID

Options: --base-url HTTPS_ORIGIN, --force, --revision N, --no-wait.
ADMIN_TOKEN comes only from the environment or untracked .env.local.
Every new lesson remains a private draft until an administrator reviews it in the site.
`);
} else if (value('--resume')) {
  const id = value('--resume')!;
  if (!/^job_[a-f0-9]{28}$/.test(id)) throw new Error('Invalid job ID.');
  await api(`/api/jobs/${id}`, { action: 'resume' });
  if (!has('--no-wait')) await waitForJob(id);
} else if (value('--batch-grade')) {
  const grade = Number(value('--batch-grade'));
  const domain = (value('--domain') ?? '').toLowerCase();
  const limit = Math.min(20, Math.max(1, Number(value('--limit') ?? 5)));
  if (!Number.isInteger(grade) || grade < 0 || grade > 12 || !Number.isInteger(limit)) throw new Error('Use a grade from 0 through 12 and an integer batch limit from 1 to 20.');
  const manifest = JSON.parse(readFileSync(path.resolve('content/manifest.json'), 'utf8')) as { concepts: { id: string; title: string; grades: number[]; domain: string; domainLabel: string; units: string[] }[]; units: { id: string; kind: string }[] };
  const authoredUnits = new Set(manifest.units.filter(unit => unit.kind === 'authored-lesson').map(unit => unit.id));
  const candidates = manifest.concepts.filter(concept => concept.grades.includes(grade)
    && (!domain || `${concept.domain} ${concept.domainLabel} ${concept.title}`.toLowerCase().split(/[^a-z0-9]+/).some(word => word === domain || word === `${domain}s`))
    && (has('--force') || !concept.units.some(id => authoredUnits.has(id)))).slice(0, limit);
  console.log(`${candidates.length} source concepts selected. The per-job and daily server budgets still apply.`);
  for (const concept of candidates) {
    if (has('--dry-run')) console.log(`${concept.id}: ${concept.title}`);
    else await submit(`Create a focused visual explanation of ${concept.title} for the source course.`, concept.id);
  }
} else if (value('--prompt')) {
  await submit(value('--prompt')!, value('--concept'));
} else {
  console.log('Provide --prompt, --batch-grade, or --resume. Run with --help for examples.');
  process.exitCode = 2;
}
