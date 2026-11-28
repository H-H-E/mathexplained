import { expect, test } from '@playwright/test';
import type { GenerationJob } from '../../lib/generation/jobs';

test('intentional new versions advance the matching revision while ordinary requests reuse revision one', async ({ page }) => {
  const prompt = 'Explain equivalent fractions.';
  const job = (revision: number, question = prompt, conceptId = '5-fractions'): GenerationJob & { canResume: boolean; requiresManualResume: boolean } => ({
    id: `job_${String(revision).padStart(28, '0')}`, schemaVersion: 1,
    input: { prompt: question, conceptId, revision, sourceCommit: 'a'.repeat(40), pipelineVersion: 'fixture-v1' },
    state: 'queued', createdAt: '2026-11-28T00:00:00Z', updatedAt: '2026-11-28T00:00:00Z',
    attempts: 0, nextRetryAt: null, lease: null, artifacts: {}, logs: [], reservedUsd: 0, chargedUsd: 0,
    canResume: true, requiresManualResume: false,
  });
  const original = job(1, '  EXPLAIN   equivalent  fractions.  '), revised = job(2);
  let saved: GenerationJob[] = [], jobReads = 0;
  const generated: { prompt: string; conceptId?: string; force?: boolean; revision?: number }[] = [];
  const resumed: string[] = [], unexpected: string[] = [];
  // Every API request is intercepted: this test cannot spend the owner's budget.
  await page.route('**/api/**', async route => {
    const request = route.request(), pathname = new URL(request.url()).pathname;
    if (pathname === '/api/admin/status') return route.fulfill({ json: { authenticated: true, ready: true, enabled: true, storage: true, authentication: true, gateway: true, publishing: true, limits: { dailyBudgetUsd: 10, jobBudgetUsd: 1, requestsPerHour: 10, concurrency: 1 } } });
    if (pathname === '/api/jobs') { jobReads++; return route.fulfill({ json: { jobs: saved } }); }
    if (pathname === '/api/generate' && request.method() === 'POST') {
      const input = request.postDataJSON(); generated.push(input);
      return route.fulfill({ json: { kind: 'job', created: input.force === true, job: input.force ? revised : original } });
    }
    if ([`/api/jobs/${original.id}`, `/api/jobs/${revised.id}`].includes(pathname)) {
      if (request.method() === 'POST') { expect(request.postDataJSON()).toEqual({ action: 'resume' }); resumed.push(pathname); }
      return route.fulfill({ json: { job: pathname.endsWith(original.id) ? original : revised, previewUrl: null } });
    }
    unexpected.push(`${request.method()} ${pathname}`);
    return route.fulfill({ status: 500, json: { error: { message: 'Unexpected mocked API request' } } });
  });
  await page.goto(`/generate/?concept=5-fractions&q=${encodeURIComponent(prompt)}`);
  await expect(page.getByRole('button', { name: 'Draft a new version', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Find or create an explanation', exact: true }).click();
  await expect(page.getByText('This request already has a saved job.', { exact: true })).toBeVisible();
  expect(generated[0]?.revision ?? 1).toBe(1);
  expect(generated[0]?.force).not.toBe(true);

  // Fresh server state differs from the empty list already held by the client.
  saved = [original, job(9, prompt, '4-fractions'), job(7, 'Explain a different question.')];
  const readsBeforeNewVersion = jobReads;
  await page.getByRole('button', { name: 'Draft a new version', exact: true }).click();
  await expect(page.getByText('Your request is saved. You can leave this page and return to the same job.', { exact: true })).toBeVisible();
  expect(generated[1]).toMatchObject({ prompt, conceptId: '5-fractions', force: true, revision: 2 });
  expect(jobReads).toBeGreaterThan(readsBeforeNewVersion);

  await page.getByRole('button', { name: 'Find or create an explanation', exact: true }).click();
  await expect(page.getByText('This request already has a saved job.', { exact: true })).toBeVisible();
  expect(generated[2]?.revision ?? 1).toBe(1);
  expect(generated[2]?.force).not.toBe(true);
  await page.getByRole('button', { name: 'Resume from checkpoint', exact: true }).click();
  await expect.poll(() => resumed).toEqual([`/api/jobs/${original.id}`]);
  expect(generated).toHaveLength(3);
  expect(unexpected).toEqual([]);
});

test('expired active jobs can resume and account failures show a manual pause without exceeding attempts', async ({ page }) => {
  const id = `job_${'b'.repeat(28)}`;
  let job = {
    id, schemaVersion: 1, input: { prompt: 'Explain an equation.', conceptId: '6-equations', revision: 1 },
    state: 'researching', attempts: 1, artifacts: {}, logs: [], chargedUsd: 0, reservedUsd: 0.01,
    canResume: true, requiresManualResume: false,
    lastFailure: undefined as undefined | { at: string; code: string; requiresManualResume: boolean },
  };
  const resumes: unknown[] = [], unexpected: string[] = [];
  // All APIs are mocked; account recovery tests must never spend model credits.
  await page.route('**/api/**', async route => {
    const request = route.request(), pathname = new URL(request.url()).pathname.replace(/\/$/, '');
    if (pathname === '/api/admin/status') return route.fulfill({ json: { authenticated: true, ready: true, enabled: true, storage: true, authentication: true, gateway: true, publishing: true, limits: { dailyBudgetUsd: 1, jobBudgetUsd: 0.25, requestsPerHour: 8, concurrency: 1 } } });
    if (pathname === '/api/jobs') return route.fulfill({ json: { jobs: [job] } });
    if (pathname === `/api/jobs/${id}`) {
      if (request.method() === 'POST') {
        resumes.push(request.postDataJSON());
        job = { ...job, state: 'failed', attempts: 2, requiresManualResume: true,
          lastFailure: { at: '2026-11-28T00:00:00Z', code: 'gateway_account_verification', requiresManualResume: true } };
      }
      return route.fulfill({ json: { job, previewUrl: null } });
    }
    unexpected.push(`${request.method()} ${pathname}`);
    return route.fulfill({ status: 500, json: { error: { message: 'Unexpected mocked API request' } } });
  });
  await page.goto('/generate/');
  await page.locator('.saved-job').click();
  await expect(page.getByRole('button', { name: 'Resume from checkpoint', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Resume from checkpoint', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your draft is paused.', exact: true })).toBeVisible();
  await expect(page.getByText('AI Gateway requires account verification.', { exact: false })).toBeVisible();
  await expect(page.getByText('Automatic retries are paused.', { exact: false })).toBeVisible();
  expect(resumes).toEqual([{ action: 'resume' }]);

  job = { ...job, attempts: 3, canResume: false };
  await page.locator('.saved-job').click();
  await expect(page.getByRole('button', { name: 'Resume from checkpoint', exact: true })).toHaveCount(0);
  await expect(page.getByText('Automatic retries are paused.', { exact: false })).toBeVisible();

  job = { ...job, state: 'needs-review', requiresManualResume: false, lastFailure: undefined };
  await page.locator('.saved-job').click();
  await expect(page.getByRole('heading', { name: 'A draft needs your review.', exact: true })).toBeVisible();
  await expect(page.getByText('Generation needs attention.', { exact: true })).toHaveCount(0);
  expect(resumes).toHaveLength(1);
  expect(unexpected).toEqual([]);
});
