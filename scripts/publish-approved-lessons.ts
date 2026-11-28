import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { LessonSchema } from '../lib/content/schema';
import { validateLesson } from '../lib/mathematics/checks';
import { getLessons } from '../lib/content/catalog';
import { hashValue } from '../lib/curriculum/ingest';
import { browserBuildFingerprint, qualifyBrowserEvidence } from '../lib/curriculum/browser-fingerprint';
import type { UnitEvidence } from '../lib/curriculum/types';
import { applyProductionEvidence, publicationCandidates, type ProductionEvidence } from '../lib/publishing/evidence';

const repository = 'H-H-E/mathexplained';
const site = new URL(process.env.MATH_SITE_URL ?? 'https://mathexplained.vercel.app');
if (site.protocol !== 'https:' || site.pathname !== '/') throw new Error('MATH_SITE_URL must be an HTTPS origin.');
if (process.env.GITHUB_REPOSITORY !== repository || process.env.GITHUB_REF !== 'refs/heads/main') throw new Error('This worker is restricted to the approved repository on main.');
const githubToken = process.env.GITHUB_TOKEN;
if (!githubToken) throw new Error('GitHub job token is unavailable.');

type ApprovedJob = { id: string; claimId: string; draftHash: string; branch: string; title: string; permanentUrl: string; files: { path: string; content: string }[] };
type PullRequest = { number: number; html_url: string; state: string; merged_at: string | null; head: { sha: string; ref: string }; base: { ref: string } };
let cachedOidc: { token: string; expiresAt: number } | null = null;

async function identity(): Promise<string> {
  if (cachedOidc && cachedOidc.expiresAt > Date.now() + 30_000) return cachedOidc.token;
  const requestUrl = process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
  const requestToken = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!requestUrl || !requestToken) throw new Error('The workflow needs id-token: write permission.');
  const url = new URL(requestUrl);
  if (url.protocol !== 'https:') throw new Error('GitHub identity endpoint must use HTTPS.');
  url.searchParams.set('audience', 'math-explained-publisher');
  const response = await fetch(url, { headers: { Authorization: `Bearer ${requestToken}` }, signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`GitHub identity request failed (${response.status}).`);
  const body = await response.json() as { value?: string };
  if (!body.value) throw new Error('GitHub did not issue a workflow identity token.');
  cachedOidc = { token: body.value, expiresAt: Date.now() + 3 * 60_000 };
  return body.value;
}

async function siteApi(endpoint: string, body?: unknown, method = body === undefined ? 'GET' : 'POST') {
  const url = new URL(endpoint, site);
  // Next.js canonicalizes APIs too; reach the endpoint without forwarding a credential through a redirect.
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  const response = await fetch(url, { method,
    headers: { Authorization: `Bearer ${await identity()}`, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(40_000), redirect: 'error',
  });
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(`Math Explained API returned ${response.status}: ${result.error?.code ?? 'unknown'}`) as Error & { status: number };
    error.status = response.status; throw error;
  }
  return result;
}

async function github<T>(endpoint: string, body?: unknown, method = body === undefined ? 'GET' : 'POST'): Promise<T> {
  if (!endpoint.startsWith(`/repos/${repository}/`)) throw new Error('Unexpected GitHub repository path.');
  const response = await fetch(`https://api.github.com${endpoint}`, { method,
    headers: { Authorization: `Bearer ${githubToken}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(30_000), redirect: 'error',
  });
  if (!response.ok) {
    const error = new Error(`GitHub ${method} returned ${response.status}.`) as Error & { status: number };
    error.status = response.status; throw error;
  }
  return await response.json() as T;
}

function cleanBuildEnvironment(): NodeJS.ProcessEnv {
  return { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !/TOKEN|SECRET|PASSWORD|PRIVATE_KEY|GATEWAY|BLOB_|ADMIN_|ACTIONS_ID_|ACTIONS_RUNTIME_/i.test(key))), NODE_ENV: process.env.NODE_ENV ?? 'production' };
}
function run(command: string, args: string[]) {
  // Literal executable/argument arrays: model-authored data never becomes shell code.
  execFileSync(command, args, { cwd: process.cwd(), env: { ...cleanBuildEnvironment(), CI: 'true', CAPTURE_SCREENSHOTS: '1' }, stdio: 'inherit', timeout: 12 * 60_000 });
}

function validatePayload(job: ApprovedJob) {
  if (!/^job_[a-f0-9]{28}$/.test(job.id) || job.branch !== `lessons/${job.id}` || !/^[a-f0-9]{64}$/.test(job.draftHash)) throw new Error('Invalid approved publication coordinates.');
  if (!Array.isArray(job.files) || job.files.length !== 2) throw new Error('The publisher accepts exactly the lesson and its audit record.');
  const lessonFile = job.files.find(file => /^content\/lessons\/[a-z0-9]+(?:-[a-z0-9]+)*\.json$/.test(file.path));
  const auditFile = job.files.find(file => file.path === `content/generation-jobs/${job.id}.json`);
  if (!lessonFile || !auditFile || job.files.some(file => typeof file.content !== 'string' || Buffer.byteLength(file.content) > 120_000)) throw new Error('Publication contains an unexpected path or oversized file.');
  const lesson = LessonSchema.parse(JSON.parse(lessonFile.content));
  if (lessonFile.path !== `content/lessons/${lesson.id}.json`) throw new Error('Lesson identifier and file path do not match.');
  if (validateLesson(lesson).status !== 'passed') throw new Error('Approved lesson failed independent mathematical verification.');
  const audit = JSON.parse(auditFile.content) as { jobId?: string; draftHash?: string };
  if (audit.jobId !== job.id || audit.draftHash !== job.draftHash) throw new Error('Audit evidence does not match the approved draft.');
  if (job.permanentUrl !== new URL(lesson.route, site).toString()) throw new Error('The permanent URL does not match the approved site and lesson.');
  return lesson;
}

function writeApprovedFiles(job: ApprovedJob) {
  const root = fs.realpathSync(process.cwd());
  for (const file of job.files) {
    const absolute = path.resolve(root, file.path);
    if (!absolute.startsWith(root + path.sep)) throw new Error('Publication path escapes the checkout.');
    fs.mkdirSync(path.dirname(absolute), { recursive: true });
    if (fs.realpathSync(path.dirname(absolute)) !== path.dirname(absolute)) throw new Error('Publication directories must not be symlinks.');
    if (fs.existsSync(absolute)) {
      if (fs.lstatSync(absolute).isSymbolicLink() || fs.readFileSync(absolute, 'utf8') !== file.content) throw new Error('Refusing to overwrite a different existing lesson or audit record.');
    } else fs.writeFileSync(absolute, file.content, { encoding: 'utf8', flag: 'wx' });
  }
}

const generatedMetadataPaths = ['content/verification.json', 'content/manifest.json', 'content/curriculum-index.json', 'content/reports/math-validation.json', 'content/reports/html-export.json'] as const;
const publicationMetadataPaths = ['content/verification.json', 'content/manifest.json', 'content/curriculum-index.json'] as const;
type PullRequestProposal = { branch: string; title: string; body: string; files: { path: string; content: string }[]; exactFiles: { path: string; content: string }[] };

async function createOrReusePullRequest(job: PullRequestProposal, baseSha: string): Promise<PullRequest> {
  const filesToCommit = job.files;
  const existing = await github<PullRequest[]>(`/repos/${repository}/pulls?state=all&head=${encodeURIComponent(`H-H-E:${job.branch}`)}&base=main&per_page=10`);
  if (existing.length) {
    const pr = existing[0];
    if (pr.state === 'closed' && !pr.merged_at) throw new Error('The previous publication PR was closed without merge. A new reviewed revision is required.');
    for (let page = 1; page <= 10; page++) {
      const changed = await github<{ filename: string }[]>(`/repos/${repository}/pulls/${pr.number}/files?per_page=100&page=${page}`);
      if (changed.some(file => !filesToCommit.some(allowed => allowed.path === file.filename))) throw new Error('An existing publication PR contains unrelated changes.');
      if (changed.length < 100) break;
      if (page === 10) throw new Error('An existing publication PR exceeds its allowed change size.');
    }
    // Verify that reuse does not silently accept branch changes after review.
    for (const file of job.exactFiles) {
      const content = await github<{ content?: string; encoding?: string }>(`/repos/${repository}/contents/${file.path}?ref=${encodeURIComponent(pr.head.sha)}`);
      if (content.encoding !== 'base64' || Buffer.from(content.content ?? '', 'base64').toString('utf8') !== file.content) throw new Error('An existing publication branch has changed since approval.');
    }
    return pr;
  }
  const base = await github<{ tree: { sha: string } }>(`/repos/${repository}/git/commits/${baseSha}`);
  const tree = await github<{ sha: string }>(`/repos/${repository}/git/trees`, {
    base_tree: base.tree.sha, tree: filesToCommit.map(file => ({ path: file.path, mode: '100644', type: 'blob', content: file.content })),
  });
  const commit = await github<{ sha: string }>(`/repos/${repository}/git/commits`, { message: job.title.slice(0, 180), tree: tree.sha, parents: [baseSha] });
  try { await github(`/repos/${repository}/git/refs`, { ref: `refs/heads/${job.branch}`, sha: commit.sha }); }
  catch (error) {
    if (!error || typeof error !== 'object' || !('status' in error) || error.status !== 422) throw error;
    const branch = await github<{ object: { sha: string } }>(`/repos/${repository}/git/ref/heads/${job.branch}`);
    const comparison = await github<{ files?: { filename: string }[] }>(`/repos/${repository}/compare/${baseSha}...${branch.object.sha}`);
    if (comparison.files?.some(file => !filesToCommit.some(allowed => allowed.path === file.filename))) throw new Error('Existing publication branch contains unrelated changes.');
    for (const file of job.exactFiles) {
      const content = await github<{ content?: string; encoding?: string }>(`/repos/${repository}/contents/${file.path}?ref=${encodeURIComponent(branch.object.sha)}`);
      if (content.encoding !== 'base64' || Buffer.from(content.content ?? '', 'base64').toString('utf8') !== file.content) throw new Error('Existing publication branch does not match the approved draft.');
    }
  }
  return github<PullRequest>(`/repos/${repository}/pulls`, {
    title: job.title.slice(0, 180), head: job.branch, base: 'main', draft: false,
    body: job.body,
  });
}

async function proposePublicationEvidence(baseSha: string) {
  const original = publicationMetadataPaths.map(filePath => ({ path: filePath, content: fs.readFileSync(filePath, 'utf8') }));
  const evidence = JSON.parse(original[0].content) as { schemaVersion: number; units: UnitEvidence[] };
  const source = JSON.parse(fs.readFileSync('content/source/snapshot.json', 'utf8')) as { commit: string };
  const lessons = getLessons();
  if (evidence.schemaVersion !== 1 || !Array.isArray(evidence.units)) throw new Error('Unsupported publication evidence schema.');
  if (!publicationCandidates(evidence.units, lessons, source.commit, site.origin).length) return;
  // One reviewable metadata proposal at a time; a schedule must never flood the repository.
  const open = await github<PullRequest[]>(`/repos/${repository}/pulls?state=open&base=main&per_page=100`);
  if (open.length >= 100 || open.some(pr => /^evidence\/[a-f0-9]{24}$/.test(pr.head.ref))) return;
  try {
    run('node', ['--import', 'tsx', 'scripts/export-html.ts']);
    const fingerprint = await browserBuildFingerprint(process.cwd());
    const qualified = qualifyBrowserEvidence(evidence.units, fingerprint);
    const candidates = publicationCandidates(qualified, lessons, source.commit, site.origin);
    if (!candidates.length) return;
    const branch = `evidence/${hashValue({ source: source.commit, fingerprint, lessons: candidates.map(unit => [unit.lessonId, unit.contentHash]).sort() }).slice(0, 24)}`;
    const previous = await github<PullRequest[]>(`/repos/${repository}/pulls?state=all&head=${encodeURIComponent(`H-H-E:${branch}`)}&base=main&per_page=1`);
    if (previous.length) return; // A closed proposal remains a human decision until the evidence changes.
    try { run('node', ['--import', 'tsx', 'scripts/verify-production.ts', '--base-url', site.origin]); }
    catch { console.log('Production evidence is not ready; the next scheduled run will recheck it.'); return; }
    const report = JSON.parse(fs.readFileSync('test-results/production-smoke.json', 'utf8')) as ProductionEvidence;
    const units = applyProductionEvidence(qualified, candidates, lessons, report, site.origin, baseSha);
    fs.writeFileSync(publicationMetadataPaths[0], JSON.stringify({ schemaVersion: 1, units }, null, 2) + '\n');
    run('npm', ['run', 'sync:curriculum']);
    const files = publicationMetadataPaths.map(filePath => ({ path: filePath, content: fs.readFileSync(filePath, 'utf8') }));
    const pr = await createOrReusePullRequest({ branch, title: `Record verified production publication for ${candidates.length} lessons`, files, exactFiles: files,
      body: `Production smoke checks verified the exact canonical lesson hashes at ${site.origin}. Existing mathematical and browser evidence matches the current content, source snapshot and renderer fingerprint.\n\nThis updates only verification, coverage manifest and curriculum index metadata for ${candidates.length} lessons. It adds no lesson content or executable code.\n\nVerified checkout: \`${baseSha}\`. Browser fingerprint: \`${fingerprint}\`. Smoke report time: ${report.verifiedAt}.\n\nReview and merge this evidence update to refresh the public coverage report. No automatic merge is configured.` }, baseSha);
    console.log(`Publication evidence awaits review: ${pr.html_url}`);
  } finally {
    // Keep a subsequent lesson PR independent of this separately reviewed metadata proposal.
    for (const file of original) fs.writeFileSync(file.path, file.content);
  }
}

async function reconcile() {
  const resume = await siteApi('/api/publisher/resume', {}, 'POST') as { resumed?: unknown; reason?: unknown };
  if (typeof resume.resumed === 'string' && /^job_[a-f0-9]{28}$/.test(resume.resumed)) {
    console.log(`Requested checkpoint resumption for ${resume.resumed}.`);
  } else if (resume.reason === 'generation_not_configured') {
    console.log('Generation is disabled or not configured; no checkpoint resumption was requested.');
  } else {
    console.log('No generation job is currently eligible for checkpoint resumption.');
  }
  const pending = await siteApi('/api/publisher/pending') as { jobs: { id: string }[] };
  for (const job of pending.jobs.slice(0, 20)) {
    try { await siteApi('/api/publisher/confirm', { jobId: job.id }); console.log(`Verified production publication ${job.id}.`); }
    catch (error) { if (!error || typeof error !== 'object' || !('status' in error) || error.status !== 409) throw error; }
  }
}

await reconcile();
const baseSha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', env: cleanBuildEnvironment() }).trim();
if (!/^[a-f0-9]{40}$/.test(baseSha)) throw new Error('Cannot resolve the reviewed checkout revision.');
try { await proposePublicationEvidence(baseSha); }
catch { console.error('Publication evidence could not be proposed. Existing lesson processing continues; inspect the evidence step before merging any coverage update.'); }
const { job } = await siteApi('/api/publisher/next', {}, 'POST') as { job: ApprovedJob | null };
if (!job) {
  console.log('No approved draft is waiting for a publication pull request.');
} else {
  try {
    const lesson = validatePayload(job);
    writeApprovedFiles(job);
    run('npm', ['run', 'typecheck']);
    run('npm', ['test']);
    run('npm', ['run', 'build']);
    run('npx', ['playwright', 'install', '--with-deps', 'chromium']);
    run('npm', ['run', 'test:browser']);
    run('node', ['--import', 'tsx', 'scripts/browser-evidence.ts']);
    run('npm', ['run', 'sync:curriculum']);
    const files = [...job.files, ...generatedMetadataPaths.map(filePath => ({ path: filePath, content: fs.readFileSync(filePath, 'utf8') }))];
    const pr = await createOrReusePullRequest({ branch: job.branch, title: job.title, files, exactFiles: job.files,
      body: `This adds an administrator-reviewed explanation mapped to the existing curriculum graph.\n\nThe lesson is structured data for the shared visual runtime. Its exact approved draft hash is \`${job.draftHash}\`. The accompanying generation record preserves source provenance, model receipts and independent mathematical evidence.\n\nValidation completed by this publishing run: schema and mathematics, TypeScript, unit tests, production build, and browser tests. The workflow ran these checks itself because GitHub job-token writes do not automatically start ordinary pull-request workflows.\n\nReview the teaching, visual model and reasoning before merging. Merging triggers the Vercel Git deployment. No automatic merge is configured.\n\nPermanent URL after deployment: ${job.permanentUrl}\n\nJob: \`${job.id}\`` }, baseSha);
    await siteApi('/api/publisher/report', { jobId: job.id, claimId: job.claimId, draftHash: job.draftHash,
      publication: { branch: job.branch, pullRequestUrl: pr.html_url, pullRequestNumber: pr.number, commitSha: pr.head.sha, permanentUrl: job.permanentUrl } });
    console.log(`Created or verified PR ${pr.html_url} for ${lesson.title}. Human review and merge are required.`);
  } catch {
    await siteApi('/api/publisher/report', { jobId: job.id, claimId: job.claimId, draftHash: job.draftHash, errorCode: 'publication_checks_or_permissions_failed' }).catch(() => undefined);
    // Avoid printing provider request objects, headers or inherited credentials.
    console.error('The approved draft was preserved, but publication checks or GitHub permissions blocked the pull request. Inspect the step results and repository Actions permissions.');
    process.exitCode = 1;
  }
}
