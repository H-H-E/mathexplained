export class ServiceError extends Error {
  constructor(public readonly code: string, message: string, public readonly status = 400) {
    super(message);
    this.name = 'ServiceError';
  }
}

export function logGenerationFailure(jobId: string, error: unknown, phase: 'background' | 'execution' | 'failure-checkpoint'): void {
  // SDK exceptions can carry credentials, request bodies and generated content.
  // Only emit the application's bounded identifiers, never the exception itself.
  const code = error instanceof ServiceError && /^[a-z][a-z0-9_]{0,63}$/.test(error.code) ? error.code : 'unexpected_error';
  console.error('[math-explained] generation failure', {
    jobId: /^job_[a-f0-9]{28}$/.test(jobId) ? jobId : 'invalid_job_id', phase, code,
  });
}

export function errorResponse(error: unknown): Response {
  if (error instanceof ServiceError) {
    return Response.json({ error: { code: error.code, message: error.message } }, {
      status: error.status,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
  // Provider exceptions can include request headers or generated content. Do not log them.
  return Response.json({ error: { code: 'service_error', message: 'The operation could not complete. Retry from its saved checkpoint.' } }, {
    status: 503,
    headers: { 'Cache-Control': 'no-store' },
  });
}
