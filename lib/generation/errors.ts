export class ServiceError extends Error {
  constructor(public readonly code: string, message: string, public readonly status = 400) {
    super(message);
    this.name = 'ServiceError';
  }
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
