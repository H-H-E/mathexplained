import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import { ServiceError } from '../generation/errors';

const issuer = 'https://token.actions.githubusercontent.com';
const audience = 'math-explained-publisher';
const workflow = 'H-H-E/mathexplained/.github/workflows/publish-approved-lessons.yml@refs/heads/main';
const keys = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks`), { timeoutDuration: 8_000 });
const subjects = new Set([
  'repo:H-H-E/mathexplained:ref:refs/heads/main',
  'repo:H-H-E@59151492/mathexplained@1475021800:ref:refs/heads/main',
]);

export function assertPublisherClaims(payload: JWTPayload): string {
  if (payload.repository !== 'H-H-E/mathexplained' || payload.repository_id !== '1475021800'
      || payload.repository_owner_id !== '59151492' || payload.ref !== 'refs/heads/main'
      || payload.workflow_ref !== workflow || !subjects.has(String(payload.sub))
      || !['schedule', 'workflow_dispatch', 'push'].includes(String(payload.event_name))
      || !/^\d+$/.test(String(payload.run_id)) || !/^\d+$/.test(String(payload.run_attempt))) {
    throw new ServiceError('publisher_identity_rejected', 'The workflow identity is not authorized to publish lessons.', 403);
  }
  return `${payload.run_id}:${payload.run_attempt}`;
}

export async function authenticatePublisher(request: Request): Promise<string> {
  if (process.env.PUBLISHING_WORKFLOW_ENABLED !== 'true') throw new ServiceError('publisher_disabled', 'The publication workflow is not enabled.', 503);
  const authorization = request.headers.get('authorization');
  if (!authorization?.startsWith('Bearer ') || authorization.length > 16_000) throw new ServiceError('unauthorized', 'A GitHub Actions identity token is required.', 401);
  try {
    const { payload } = await jwtVerify(authorization.slice(7), keys, {
      issuer, audience, algorithms: ['RS256'], clockTolerance: 10, maxTokenAge: '10 minutes',
      requiredClaims: ['iss', 'aud', 'exp', 'iat', 'nbf', 'sub', 'repository_id', 'repository_owner_id', 'workflow_ref', 'run_id', 'run_attempt'],
    });
    return assertPublisherClaims(payload);
  } catch (error) {
    if (error instanceof ServiceError) throw error;
    throw new ServiceError('invalid_publisher_token', 'The workflow identity token could not be verified.', 401);
  }
}
