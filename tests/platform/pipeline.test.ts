import test from 'node:test';
import assert from 'node:assert/strict';
import { runJob, runJobInBackground } from '../../lib/generation/pipeline';
import { logGenerationFailure, ServiceError } from '../../lib/generation/errors';
import { productionStore } from '../../lib/generation/storage';
import { freshLedger, type GenerationJob } from '../../lib/generation/jobs';
import { POST as jobAction } from '../../app/api/jobs/[id]/route';

const jobId = `job_${'a'.repeat(28)}`;
const fixture = (): GenerationJob => ({
  id: jobId, schemaVersion: 1,
  input: { prompt: 'Explain an equation.', conceptId: '6-equations', sourceCommit: 'b'.repeat(40), revision: 1, pipelineVersion: 'test' },
  state: 'researching', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), attempts: 1,
  nextRetryAt: null, lease: { token: 'private-lease-token', expiresAt: new Date(Date.now() + 60_000).toISOString() },
  artifacts: {}, logs: [], reservedUsd: 0.01, chargedUsd: 0,
});

async function configured(run: () => Promise<void>) {
  const values = { GENERATION_ENABLED: 'true', ADMIN_TOKEN: 'test-only-administrator-key-32-characters-long',
    BLOB_READ_WRITE_TOKEN: 'test-only-blob-key', AI_GATEWAY_API_KEY: 'test-only-gateway-key', GENERATION_MAX_ATTEMPTS: '3' };
  const previous = Object.fromEntries(Object.keys(values).map(key => [key, process.env[key]]));
  const read = productionStore.read;
  const write = productionStore.write;
  Object.assign(process.env, values);
  productionStore.write = async () => { throw new Error('This acquisition test must not write or call a provider.'); };
  try { await run(); }
  finally {
    productionStore.read = read;
    productionStore.write = write;
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
}

test('an already leased job returns its durable state without starting another attempt', async () => {
  await configured(async () => {
    const ledger = freshLedger();
    ledger.jobs[jobId] = fixture();
    productionStore.read = async <T>() => ({ value: structuredClone(ledger) as T, etag: 'strong-version' });
    const result = await runJob(jobId);
    assert.equal(result?.attempts, 1);
    assert.equal(result?.state, 'researching');
    assert.equal(result?.reservedUsd, 0.01);
  });
});

test('storage contention is not mistaken for an already running job', async () => {
  await configured(async () => {
    productionStore.read = async () => { throw new ServiceError('storage_busy', 'Queue update did not persist.', 409); };
    await assert.rejects(runJob(jobId), error => error instanceof ServiceError && error.code === 'storage_busy');
  });
});

test('an exhausted retry limit is reported instead of silently returning a failed job', async () => {
  await configured(async () => {
    const ledger = freshLedger();
    ledger.jobs[jobId] = { ...fixture(), state: 'failed', attempts: 3, lease: null };
    productionStore.read = async <T>() => ({ value: structuredClone(ledger) as T, etag: 'strong-version' });
    await assert.rejects(runJob(jobId), error => error instanceof ServiceError && error.code === 'retry_limit');
    const response = await jobAction(new Request(`https://math.example/api/jobs/${jobId}/`, { method: 'POST',
      headers: { authorization: `Bearer ${process.env.ADMIN_TOKEN}`, 'content-type': 'application/json' }, body: JSON.stringify({ action: 'resume' }) }), { params: Promise.resolve({ id: jobId }) });
    assert.equal(response.status, 409);
    assert.equal((await response.json()).error.code, 'retry_limit');
  });
});

test('background acquisition failures log only bounded diagnostic identifiers', async t => {
  const output: unknown[][] = [];
  t.mock.method(console, 'error', (...args: unknown[]) => { output.push(args); });
  await configured(async () => {
    productionStore.read = async () => { throw new ServiceError('storage_busy', 'Authorization: Bearer private-secret; prompt: private-content', 409); };
    await runJobInBackground(jobId);
    productionStore.read = async () => { throw Object.assign(new Error('Bearer private-secret'), { headers: { Authorization: 'private-secret' }, cause: 'private-content' }); };
    await runJobInBackground(jobId);
  });
  assert.deepEqual(output, [
    ['[math-explained] generation failure', { jobId, phase: 'background', code: 'storage_busy' }],
    ['[math-explained] generation failure', { jobId, phase: 'background', code: 'unexpected_error' }],
  ]);
  assert.doesNotMatch(JSON.stringify(output), /private-secret|private-content|Authorization|headers|cause/);
});

test('malformed diagnostic identifiers cannot inject arbitrary text into logs', t => {
  const output: unknown[][] = [];
  t.mock.method(console, 'error', (...args: unknown[]) => { output.push(args); });
  logGenerationFailure('private-input\nsecret', new ServiceError('private-input\nsecret', 'private-message'), 'execution');
  assert.deepEqual(output, [['[math-explained] generation failure', { jobId: 'invalid_job_id', phase: 'execution', code: 'unexpected_error' }]]);
});
