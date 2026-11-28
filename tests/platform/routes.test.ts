import test from 'node:test';
import assert from 'node:assert/strict';
import { POST as generate } from '../../app/api/generate/route';
import { GET as jobs } from '../../app/api/jobs/route';
import { POST as publisher } from '../../app/api/publisher/next/route';
import { POST as signIn } from '../../app/api/admin/session/route';
import { productionStore } from '../../lib/generation/storage';

test('anonymous paid generation and job listing fail before any durable storage or Gateway call', async () => {
  const previous = process.env.ADMIN_TOKEN;
  const read = productionStore.read;
  process.env.ADMIN_TOKEN = 'test-only-administrator-key-32-characters-long';
  let reads = 0;
  productionStore.read = async () => { reads++; throw new Error('Unexpected storage access'); };
  try {
    const response = await generate(new Request('https://math.example/api/generate', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ prompt: 'Create a new explanation.', conceptId: 'k-number', force: true }) }));
    assert.equal(response.status, 401);
    assert.equal((await response.json()).error.code, 'unauthorized');
    assert.equal((await jobs(new Request('https://math.example/api/jobs'))).status, 401);
    assert.equal(reads, 0);
  } finally { productionStore.read = read; if (previous === undefined) delete process.env.ADMIN_TOKEN; else process.env.ADMIN_TOKEN = previous; }
});

test('publication API fails closed without a valid workflow identity', async () => {
  const previous = process.env.PUBLISHING_WORKFLOW_ENABLED;
  process.env.PUBLISHING_WORKFLOW_ENABLED = 'true';
  try {
    assert.equal((await publisher(new Request('https://math.example/api/publisher/next', { method: 'POST' }))).status, 401);
  } finally { if (previous === undefined) delete process.env.PUBLISHING_WORKFLOW_ENABLED; else process.env.PUBLISHING_WORKFLOW_ENABLED = previous; }
});

test('an admin session cannot be established by a cross-origin POST', async () => {
  const response = await signIn(new Request('https://math.example/api/admin/session', { method: 'POST', headers: { origin: 'https://another.example', 'content-type': 'application/json' }, body: '{"token":"irrelevant"}' }));
  assert.equal(response.status, 403);
  assert.equal(response.headers.has('set-cookie'), false);
});
