import fs from 'node:fs/promises';
import { getLessons } from '../lib/content/catalog';
import { hashValue } from '../lib/curriculum/ingest';
import { escapeHtml } from '../lib/rendering/escape';

const argumentIndex = process.argv.indexOf('--base-url');
const base = new URL(argumentIndex >= 0 ? process.argv[argumentIndex + 1]! : process.env.BASE_URL ?? process.env.NEXT_PUBLIC_SITE_URL ?? 'https://mathexplained.vercel.app');
if (base.protocol !== 'https:' && base.hostname !== '127.0.0.1' && base.hostname !== 'localhost') throw new Error('Verify an HTTPS production origin.');
const lessons = getLessons();
const checks: { path: string; passed: boolean; status: number; note: string; lessonId?: string; contentHash?: string }[] = [];

async function verifyDocument(route: string, title?: string, lessonId?: string, contentHash?: string) {
  try {
    const response = await fetch(new URL(route, base), { redirect: 'follow', signal: AbortSignal.timeout(20_000) });
    const html = await response.text();
    const passed = response.status === 200 && !!response.headers.get('content-type')?.includes('text/html') && /<!doctype html>/i.test(html)
      && (!title || html.includes(escapeHtml(title))) && (!lessonId || html.includes('lesson-data'))
      && (!contentHash || html.includes(`<meta name="math-lesson-content-hash" content="${contentHash}">`));
    checks.push({ path: route, passed, status: response.status, note: passed ? 'Real instructional HTML served.' : 'Missing route, incorrect title or incomplete HTML.', lessonId, contentHash });
  } catch { checks.push({ path: route, passed: false, status: 0, note: 'Request failed or timed out.', lessonId, contentHash }); }
}

for (const route of ['/', '/topics/', '/curriculum/', '/generate/', '/admin/']) await verifyDocument(route);
for (let index = 0; index < lessons.length; index += 4) {
  await Promise.all(lessons.slice(index, index + 4).map(lesson => verifyDocument(lesson.route, lesson.title, lesson.id, hashValue(lesson))));
}
for (const route of ['/runtime/lesson.js', '/runtime/styles.css', '/favicon.svg', '/sitemap.xml']) {
  const response = await fetch(new URL(route, base), { signal: AbortSignal.timeout(20_000) });
  checks.push({ path: route, passed: response.status === 200, status: response.status, note: 'Published shared asset or sitemap.' });
}
for (const route of ['/api/jobs', '/api/jobs/job_0000000000000000000000000000/preview']) {
  const response = await fetch(new URL(route, base), { signal: AbortSignal.timeout(20_000) });
  checks.push({ path: route, passed: [401, 503].includes(response.status), status: response.status, note: 'Anonymous access must be rejected (401), or fail closed when admin is unconfigured (503).' });
}
const generation = await fetch(new URL('/api/generate', base), { method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ prompt: 'Create a new explanation for this security smoke test.', conceptId: lessons[0]?.sourceConceptIds[0] ?? 'k-number', force: true }), signal: AbortSignal.timeout(20_000) });
checks.push({ path: '/api/generate', passed: [401, 503].includes(generation.status), status: generation.status, note: 'An anonymous request cannot charge Gateway or create a job.' });
const report = { schemaVersion: 1, baseUrl: base.origin, verifiedAt: new Date().toISOString(), passed: checks.every(check => check.passed), lessonCount: lessons.length, checks };
await fs.mkdir('test-results', { recursive: true });
await fs.writeFile('test-results/production-smoke.json', JSON.stringify(report, null, 2) + '\n');
console.log(`${checks.filter(check => check.passed).length}/${checks.length} production smoke checks passed across ${lessons.length} lesson documents.`);
for (const check of checks.filter(check => !check.passed)) console.error(`${check.path}: ${check.status} ${check.note}`);
if (!report.passed) process.exitCode = 1;
