import test from 'node:test';
import assert from 'node:assert/strict';
import { createAdminCookie, isAdministrator, requireAdministrator, readBoundedJson } from '../../lib/generation/auth';
import { assertPublisherClaims } from '../../lib/publishing/oidc';
import { readModelPrice, upperBoundCost } from '../../lib/gateway/client';
import { configurationStatus } from '../../lib/generation/config';

test('admin bearer and HttpOnly session authenticate; tampered sessions and cross-origin mutations fail', () => {
  const previous = process.env.ADMIN_TOKEN;
  process.env.ADMIN_TOKEN = 'test-only-secret-key-with-at-least-32-characters';
  try {
    const token = process.env.ADMIN_TOKEN;
    assert.equal(isAdministrator(new Request('https://math.example/api/jobs', { headers: { authorization: `Bearer ${token}` } })), true);
    assert.equal(isAdministrator(new Request('https://math.example/api/jobs', { headers: { authorization: 'Bearer wrong' } })), false);
    const cookie = createAdminCookie(token);
    assert.match(cookie, /HttpOnly; SameSite=Strict/);
    const request = new Request('https://math.example/api/generate', { method: 'POST', headers: { cookie, origin: 'https://math.example' } });
    assert.doesNotThrow(() => requireAdministrator(request, true));
    assert.throws(() => requireAdministrator(new Request('https://math.example/api/generate', { method: 'POST', headers: { cookie, origin: 'https://evil.example' } }), true), /must be submitted/);
    assert.equal(isAdministrator(new Request('https://math.example/api/jobs', { headers: { cookie: cookie.replace(/math_admin=./, 'math_admin=0') } })), false);
  } finally { if (previous === undefined) delete process.env.ADMIN_TOKEN; else process.env.ADMIN_TOKEN = previous; }
});

test('JSON body limits are enforced against streamed bytes, not only Content-Length', async () => {
  const request = new Request('https://math.example/api/generate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ prompt: 'x'.repeat(500) }) });
  await assert.rejects(() => readBoundedJson(request, 100), /too large/);
});

test('publisher claims reject forks, wrong workflows, PR events, and renamed identities', () => {
  const claims = { sub: 'repo:H-H-E@59151492/mathexplained@1475021800:ref:refs/heads/main', repository: 'H-H-E/mathexplained', repository_id: '1475021800', repository_owner_id: '59151492', ref: 'refs/heads/main',
    workflow_ref: 'H-H-E/mathexplained/.github/workflows/publish-approved-lessons.yml@refs/heads/main', event_name: 'workflow_dispatch', run_id: '1234', run_attempt: '1' };
  assert.equal(assertPublisherClaims(claims), '1234:1');
  for (const invalid of [{ repository_id: '99' }, { ref: 'refs/heads/attack' }, { workflow_ref: 'H-H-E/mathexplained/.github/workflows/ci.yml@refs/heads/main' }, { event_name: 'pull_request_target' }, { repository_owner_id: '999' }]) {
    assert.throws(() => assertPublisherClaims({ ...claims, ...invalid }), /not authorized/);
  }
});

test('price calculation uses the largest tier and reserves bounded input, schema, output and overhead', () => {
  const model = readModelPrice({ id: 'example/model', tags: ['structured-output'], pricing: { input: '0.000001', input_tiers: [{ cost: '0.000002' }], output: '0.000004' }, max_tokens: 10000 });
  assert.equal(model.input, 0.000002);
  const cost = upperBoundCost('1234', 100, [model], 1000);
  assert.ok(cost > (4 + 100 + 4096) * 0.000002 + 1000 * 0.000004);
  assert.throws(() => readModelPrice({ id: 'bad/model', tags: [], pricing: { input: '0.000001', output: '0.000001' } }), /structured-output/);
});

test('readiness recognizes request-context OIDC without an environment token and handles absent context safely', () => {
  const names = ['VERCEL_OIDC_TOKEN', 'AI_GATEWAY_API_KEY', 'BLOB_READ_WRITE_TOKEN', 'BLOB_STORE_ID', 'ADMIN_TOKEN', 'GENERATION_ENABLED'] as const;
  const previous = Object.fromEntries(names.map(name => [name, process.env[name]]));
  const contextKey = Symbol.for('@vercel/request-context');
  const target = globalThis as typeof globalThis & Record<symbol, unknown>;
  const oldContext = target[contextKey];
  for (const name of names) delete process.env[name];
  process.env.BLOB_STORE_ID = 'store_test_only';
  process.env.ADMIN_TOKEN = 'test-only-key-at-least-32-characters-long';
  process.env.GENERATION_ENABLED = 'true';
  try {
    target[contextKey] = { get: () => ({}) };
    assert.equal(configurationStatus().ready, false);
    target[contextKey] = { get: () => ({ headers: { 'x-vercel-oidc-token': 'test-only-request-context-token' } }) };
    const status = configurationStatus();
    assert.equal(status.ready, true);
    assert.equal(status.storage, true);
    assert.equal(status.gateway, true);
    assert.equal(JSON.stringify(status).includes('test-only-request-context-token'), false);
  } finally {
    if (oldContext === undefined) delete target[contextKey]; else target[contextKey] = oldContext;
    for (const name of names) { if (previous[name] === undefined) delete process.env[name]; else process.env[name] = previous[name]; }
  }
});
