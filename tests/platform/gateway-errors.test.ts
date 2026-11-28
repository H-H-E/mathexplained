import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyGatewayFailure } from '../../lib/gateway/errors';
import { ServiceError } from '../../lib/generation/errors';

test('Gateway authentication and denied account/model access have distinct static codes', () => {
  assert.equal(classifyGatewayFailure({ statusCode: 401, message: 'private-credential' }).code, 'gateway_authentication');
  for (const type of ['forbidden', 'access_policy_denied', 'unknown']) {
    const failure = classifyGatewayFailure({ statusCode: 403, type, message: 'private-provider-message' });
    assert.equal(failure.code, 'gateway_access_denied');
    assert.doesNotMatch(failure.message, /private-provider-message/);
  }
});

test('the known customer verification code is recognized without retaining the provider response', () => {
  const failure = classifyGatewayFailure({ statusCode: 403,
    cause: { responseBody: JSON.stringify({ error: { code: 'customer_verification_required', message: 'private-account-details' } }), headers: { authorization: 'private-credential' } },
  });
  assert.equal(failure.code, 'gateway_account_verification');
  assert.doesNotMatch(JSON.stringify(failure), /private-account|private-credential|headers|responseBody/);
  assert.match(failure.message, /Complete the team verification/);
});

test('malformed or oversized Gateway responses cannot inject text into a saved failure', () => {
  for (const responseBody of ['not-json private-data', 'x'.repeat(16_385), JSON.stringify({ error: { code: 'private-data' } })]) {
    const failure = classifyGatewayFailure({ statusCode: 403, cause: { responseBody } });
    assert.equal(failure.code, 'gateway_access_denied');
    assert.doesNotMatch(failure.message, /private-data/);
  }
});

test('credit exhaustion, transient rate limits and internal errors keep separate retry causes', () => {
  assert.equal(classifyGatewayFailure({ statusCode: 402 }).code, 'gateway_budget');
  assert.equal(classifyGatewayFailure({ statusCode: 429 }).code, 'gateway_rate_limit');
  assert.equal(classifyGatewayFailure(new Error('private-body')).code, 'gateway_generation_failed');
  const internal = new ServiceError('storage_busy', 'Retry the conditional update.', 409);
  assert.equal(classifyGatewayFailure(internal), internal);
});
