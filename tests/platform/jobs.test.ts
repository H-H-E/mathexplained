import test from 'node:test';
import assert from 'node:assert/strict';
import { enqueue, acquireJob, reserveCall, settleCall, readJob, stableJobId, cancelJob, jobForClient, LEDGER_PATH, type GenerationInput, type Ledger } from '../../lib/generation/jobs';
import { VersionConflict, type JsonStore, type JsonSnapshot } from '../../lib/generation/storage';
import { approvePublication, claimPublication, reportPublication } from '../../lib/publishing/queue';

class MemoryStore implements JsonStore {
  values = new Map<string, { value: unknown; version: number }>();
  async read<T>(path: string): Promise<JsonSnapshot<T> | null> {
    const found = this.values.get(path);
    return found ? { value: structuredClone(found.value) as T, etag: String(found.version) } : null;
  }
  async write<T>(path: string, value: T, expected: string | null): Promise<string> {
    const found = this.values.get(path);
    if (expected !== (found ? String(found.version) : null)) throw new VersionConflict();
    const version = (found?.version ?? 0) + 1;
    this.values.set(path, { value: structuredClone(value), version });
    return String(version);
  }
}
const input: GenerationInput = { prompt: 'Explain equivalent fractions', conceptId: 'fraction-equivalence', sourceCommit: 'a'.repeat(40), revision: 1, pipelineVersion: 'test-v1' };

test('normalized versioned requests have stable IDs while revisions change them', () => {
  assert.equal(stableJobId(input), stableJobId({ ...input, prompt: '  EXPLAIN equivalent   fractions  ' }));
  assert.equal(stableJobId(input), stableJobId({ pipelineVersion: input.pipelineVersion, revision: input.revision, sourceCommit: input.sourceCommit, conceptId: input.conceptId, prompt: input.prompt }));
  assert.notEqual(stableJobId(input), stableJobId({ ...input, revision: 2 }));
  assert.notEqual(stableJobId(input), stableJobId({ ...input, sourceCommit: 'b'.repeat(40) }));
});

test('parallel duplicate requests create one durable job', async () => {
  const store = new MemoryStore();
  const results = await Promise.all(Array.from({ length: 5 }, () => enqueue(input, store)));
  assert.equal(results.filter(result => result.created).length, 1);
  const ledger = await store.read<Ledger>(LEDGER_PATH);
  assert.equal(Object.keys(ledger!.value.jobs).length, 1);
  assert.equal(ledger!.value.requests.length, 1);
});

test('worker leases prevent concurrent execution and protect cancelled jobs', async () => {
  const store = new MemoryStore();
  const { job } = await enqueue(input, store);
  const { token } = await acquireJob(job.id, store);
  await assert.rejects(() => acquireJob(job.id, store), /already running/);
  await cancelJob(job.id, store);
  await assert.rejects(() => reserveCall(job.id, token, 0.01, store), /no longer owns/);
  assert.equal((await readJob(job.id, store))!.state, 'cancelled');
});

test('concurrent reservations cannot exceed the per-job budget', async () => {
  const store = new MemoryStore();
  const { job } = await enqueue(input, store);
  const { token } = await acquireJob(job.id, store);
  const results = await Promise.allSettled([reserveCall(job.id, token, 0.15, store), reserveCall(job.id, token, 0.15, store)]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  assert.equal((await readJob(job.id, store))!.reservedUsd, 0.15);
});

test('unknown provider costs stay charged and settlements are idempotent', async () => {
  const store = new MemoryStore();
  const { job } = await enqueue(input, store);
  const { token } = await acquireJob(job.id, store);
  const reservation = await reserveCall(job.id, token, 0.08, store);
  await settleCall(reservation, null, store);
  await settleCall(reservation, 0.001, store);
  const saved = (await readJob(job.id, store))!;
  assert.equal(saved.chargedUsd, 0.08);
  assert.equal(saved.reservedUsd, 0);
  assert.equal((await store.read<Ledger>(LEDGER_PATH))!.value.dailySpend[new Date().toISOString().slice(0, 10)], 0.08);
});

test('public job representation never exposes worker or publication claim tokens', async () => {
  const store = new MemoryStore();
  const { job } = await enqueue(input, store);
  const acquired = await acquireJob(job.id, store);
  const client = jobForClient({ ...acquired.job, approval: { at: '', draftHash: 'a'.repeat(64), reviewNote: 'Checked examples', claim: { id: 'private', worker: 'private', expiresAt: '' } } });
  assert.equal('lease' in client, false);
  assert.equal(client.approval!.claim, undefined);
});

test('publication requires exact reviewed hash, one workflow claim, and fixed repository coordinates', async () => {
  const store = new MemoryStore();
  const { job } = await enqueue(input, store);
  await assert.rejects(() => approvePublication(job.id, 'a'.repeat(64), 'Checked every answer', store), /completed draft/);
  const ledger = (await store.read<Ledger>(LEDGER_PATH))!;
  ledger.value.jobs[job.id].state = 'needs-review';
  await store.write(LEDGER_PATH, ledger.value, ledger.etag);
  await approvePublication(job.id, 'a'.repeat(64), 'Checked every answer and visual mapping.', store);
  const claims = await Promise.all([claimPublication('123:1', store), claimPublication('456:1', store)]);
  const claim = claims.find(Boolean)!;
  assert.equal(claims.filter(Boolean).length, 1);
  const worker = claim.job.approval!.claim!.worker;
  await assert.rejects(() => reportPublication({ jobId: job.id, claimId: claim.claimId, worker, draftHash: 'b'.repeat(64), errorCode: 'failed' }, store), /does not match/);
  await assert.rejects(() => reportPublication({ jobId: job.id, claimId: claim.claimId, worker, draftHash: 'a'.repeat(64), publication: {
    branch: 'main', pullRequestUrl: 'https://github.com/H-H-E/mathexplained/pull/2', pullRequestNumber: 2, commitSha: 'c'.repeat(40), permanentUrl: 'https://example.com/lesson/',
  } }, store), /invalid repository/);
});
