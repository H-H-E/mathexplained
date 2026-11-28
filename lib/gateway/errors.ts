import { ServiceError } from '../generation/errors';

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function customerVerificationRequired(error: unknown): boolean {
  const outer = record(error);
  // The SDK may retain the Gateway error code only in the underlying API error.
  // Inspect a bounded response for one known code; never persist its message/body.
  for (const value of [outer, record(outer?.cause), record(outer?.response)]) {
    if (!value) continue;
    const fields = [value, record(value.error), record(record(value.data)?.error)];
    if (typeof value.responseBody === 'string' && value.responseBody.length <= 16_384) {
      try { fields.push(record(record(JSON.parse(value.responseBody))?.error)); } catch { /* Non-JSON provider errors remain generic. */ }
    }
    if (fields.some(field => field?.code === 'customer_verification_required' || field?.type === 'customer_verification_required')) return true;
  }
  return false;
}

export function classifyGatewayFailure(error: unknown): ServiceError {
  if (error instanceof ServiceError) return error;
  const status = Number(record(error)?.statusCode ?? 0);
  if (status === 401) return new ServiceError('gateway_authentication', 'AI Gateway credentials were rejected. An administrator must check authentication before resuming.', 503);
  if (status === 403 && customerVerificationRequired(error)) return new ServiceError('gateway_account_verification', 'AI Gateway requires account verification. Complete the team verification in Vercel before manually resuming.', 503);
  if (status === 403) return new ServiceError('gateway_access_denied', 'AI Gateway denied account or model access. Check team verification, eligible models and access policies before manually resuming.', 503);
  if (status === 402) return new ServiceError('gateway_budget', 'AI Gateway credits or a platform spend limit prevented generation. Check the team allowance before manually resuming.', 503);
  if (status === 429) return new ServiceError('gateway_rate_limit', 'AI Gateway is rate limited. The job can resume after backoff.', 429);
  return new ServiceError('gateway_generation_failed', 'The model request did not produce a complete valid result. Its saved job can be retried.', 503);
}
