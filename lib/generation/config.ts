import { ServiceError } from './errors';
import { getVercelOidcTokenSync } from '@vercel/oidc';

function positiveNumber(name: string, fallback: number, upperBound: number): number {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isFinite(value) || value <= 0 || value > upperBound) {
    throw new ServiceError('configuration_error', `${name} must be positive and at most ${upperBound}.`, 503);
  }
  return value;
}

export function generationConfig() {
  return {
    enabled: process.env.GENERATION_ENABLED === 'true',
    draftModel: process.env.AI_GATEWAY_DRAFT_MODEL ?? 'google/gemini-3.6-flash',
    planModel: process.env.AI_GATEWAY_PLAN_MODEL ?? 'google/gemini-3.5-flash-lite',
    reviewModel: process.env.AI_GATEWAY_REVIEW_MODEL ?? 'google/gemini-3.6-flash',
    fallbackModels: (process.env.AI_GATEWAY_FALLBACK_MODELS ?? '').split(',').map(value => value.trim()).filter(Boolean),
    dailyBudgetUsd: positiveNumber('GENERATION_DAILY_BUDGET_USD', 2, 1000),
    jobBudgetUsd: positiveNumber('GENERATION_JOB_BUDGET_USD', 0.25, 10),
    requestsPerHour: Math.floor(positiveNumber('GENERATION_REQUESTS_PER_HOUR', 8, 100)),
    maxConcurrency: Math.floor(positiveNumber('GENERATION_MAX_CONCURRENCY', 1, 4)),
    maxAttempts: Math.floor(positiveNumber('GENERATION_MAX_ATTEMPTS', 3, 5)),
    maxOutputTokens: Math.floor(positiveNumber('GENERATION_MAX_OUTPUT_TOKENS', 7000, 12000)),
    leaseMilliseconds: 5 * 60 * 1000,
    repository: 'H-H-E/mathexplained',
    baseBranch: 'main',
    schemaVersion: 1 as const,
    pipelineVersion: '2026-11-28.1',
  };
}

export function configurationStatus() {
  const config = generationConfig();
  // Deployed functions receive a rotating token through Vercel request context;
  // local linked development can instead provide VERCEL_OIDC_TOKEN. Match the SDK.
  let oidcAvailable = false;
  try { oidcAvailable = Boolean(getVercelOidcTokenSync().trim()); } catch { /* Public/build requests may have no OIDC context. */ }
  const storage = Boolean(process.env.BLOB_READ_WRITE_TOKEN || (process.env.BLOB_STORE_ID && oidcAvailable));
  const authentication = Boolean(process.env.ADMIN_TOKEN && process.env.ADMIN_TOKEN.length >= 32);
  const gateway = Boolean(process.env.AI_GATEWAY_API_KEY || oidcAvailable);
  const publishing = process.env.PUBLISHING_WORKFLOW_ENABLED === 'true';
  return { enabled: config.enabled, ready: config.enabled && storage && authentication && gateway, storage, authentication, gateway, publishing,
    models: { drafting: config.draftModel, planning: config.planModel, review: config.reviewModel },
    limits: { dailyBudgetUsd: config.dailyBudgetUsd, jobBudgetUsd: config.jobBudgetUsd, requestsPerHour: config.requestsPerHour, concurrency: config.maxConcurrency },
  };
}

export function requireGenerationConfiguration(): void {
  const status = configurationStatus();
  if (!status.enabled) throw new ServiceError('generation_disabled', 'New generation is disabled by the administrator. Existing lessons remain available.', 503);
  if (!status.storage) throw new ServiceError('storage_not_configured', 'Connect a private Vercel Blob store before generating lessons.', 503);
  if (!status.gateway) throw new ServiceError('gateway_not_configured', 'AI Gateway authentication is not configured on this deployment.', 503);
  if (!status.authentication) throw new ServiceError('admin_not_configured', 'Administrator authentication must be configured before paid generation is enabled.', 503);
}
