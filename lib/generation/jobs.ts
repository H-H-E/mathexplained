import { createHash, randomUUID } from 'node:crypto';
import { generationConfig } from './config';
import { ServiceError } from './errors';
import { mutateJson, productionStore, type JsonStore } from './storage';

export const JOB_STATES = ['queued', 'researching', 'drafting', 'validating', 'rendering', 'testing', 'publishing', 'published', 'failed', 'needs-review', 'cancelled'] as const;
export type JobState = typeof JOB_STATES[number];
export type GenerationInput = {
  prompt: string;
  conceptId: string;
  sourceCommit: string;
  revision: number;
  pipelineVersion: string;
};
export type JobLog = { at: string; state: JobState; message: string };
export type ModelReceipt = { at: string; task: string; model: string; generationId: string | null; inputTokens: number | null; outputTokens: number | null; chargedUsd: number };
export type GenerationJob = {
  id: string;
  schemaVersion: 1;
  input: GenerationInput;
  state: JobState;
  createdAt: string;
  updatedAt: string;
  attempts: number;
  nextRetryAt: string | null;
  lease: { token: string; expiresAt: string } | null;
  artifacts: { blueprint?: string; lesson?: string; review?: string; validation?: string; preview?: string };
  logs: JobLog[];
  reservedUsd: number;
  chargedUsd: number;
  calls?: ModelReceipt[];
  lastFailure?: { at: string; code: string; requiresManualResume: boolean };
  approval?: { at: string; draftHash: string; reviewNote: string; claim?: { id: string; worker: string; expiresAt: string }; lastError?: string };
  publication?: { branch: string; pullRequestUrl: string; pullRequestNumber: number; commitSha: string; permanentUrl: string; mergedAt?: string };
};
type Reservation = { jobId: string; amount: number; at: string; settled: boolean; charged: number };
export type Ledger = {
  schemaVersion: 1;
  jobs: Record<string, GenerationJob>;
  dailySpend: Record<string, number>;
  requests: string[];
  reservations: Record<string, Reservation>;
};
export const LEDGER_PATH = 'math-explained/v1/ledger.json';
export const freshLedger = (): Ledger => ({ schemaVersion: 1, jobs: {}, dailySpend: {}, requests: [], reservations: {} });
const timestamp = () => new Date().toISOString();
const manualResumeCodes = new Set([
  'gateway_authentication', 'gateway_account_verification', 'gateway_access_denied', 'gateway_budget',
  'model_not_supported', 'model_unavailable', 'generation_disabled', 'storage_not_configured',
  'gateway_not_configured', 'admin_not_configured', 'configuration_error',
]);

export function requiresManualResume(job: GenerationJob): boolean {
  if (job.state !== 'failed') return false;
  if (job.lastFailure) return job.lastFailure.requiresManualResume || manualResumeCodes.has(job.lastFailure.code);
  // Preserve jobs written before explicit failure metadata existed. Only recognize
  // the application's own bounded log format and static configuration-error codes.
  const previousCode = /^Generation paused \(([a-z_]{1,64})\)\./.exec(job.logs.at(-1)?.message ?? '')?.[1];
  return previousCode !== undefined && manualResumeCodes.has(previousCode);
}

export function canResumeJob(job: GenerationJob, now = Date.now()): boolean {
  return ['queued', 'researching', 'drafting', 'validating', 'rendering', 'testing', 'failed'].includes(job.state)
    && job.attempts < generationConfig().maxAttempts
    && (!job.lease || Date.parse(job.lease.expiresAt) < now)
    && (!job.nextRetryAt || Date.parse(job.nextRetryAt) <= now);
}

export function canAutomaticallyResumeJob(job: GenerationJob, now = Date.now()): boolean {
  return canResumeJob(job, now) && !requiresManualResume(job);
}

export function stableJobId(input: GenerationInput): string {
  const normalized = { pipelineVersion: input.pipelineVersion, sourceCommit: input.sourceCommit, conceptId: input.conceptId,
    revision: input.revision, prompt: input.prompt.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase() };
  return `job_${createHash('sha256').update(JSON.stringify(normalized)).digest('hex').slice(0, 28)}`;
}

export function validJobId(value: string): boolean { return /^job_[a-f0-9]{28}$/.test(value); }
function requireJob(ledger: Ledger, id: string): GenerationJob {
  const job = ledger.jobs[id];
  if (!job) throw new ServiceError('job_not_found', 'That generation job does not exist.', 404);
  return job;
}
function ownedJob(ledger: Ledger, id: string, token: string): GenerationJob {
  const job = requireJob(ledger, id);
  if (!job.lease || job.lease.token !== token || Date.parse(job.lease.expiresAt) < Date.now()) {
    throw new ServiceError('lease_expired', 'This worker no longer owns the job. Resume it from the last checkpoint.', 409);
  }
  return job;
}
function appendLog(job: GenerationJob, state: JobState, message: string): void {
  job.state = state;
  job.updatedAt = timestamp();
  job.logs.push({ at: job.updatedAt, state, message });
  job.logs = job.logs.slice(-100);
}

export async function enqueue(input: GenerationInput, store: JsonStore = productionStore): Promise<{ job: GenerationJob; created: boolean }> {
  const id = stableJobId(input);
  return mutateJson<Ledger, { job: GenerationJob; created: boolean }>(store, LEDGER_PATH, freshLedger, ledger => {
    if (ledger.jobs[id]) return { value: ledger, result: { job: ledger.jobs[id], created: false } };
    const config = generationConfig();
    const hourAgo = Date.now() - 3600_000;
    ledger.requests = ledger.requests.filter(at => Date.parse(at) > hourAgo);
    if (ledger.requests.length >= config.requestsPerHour) throw new ServiceError('rate_limit', 'The hourly generation limit has been reached. Existing lessons are still available.', 429);
    if (Object.keys(ledger.jobs).length >= 3000) throw new ServiceError('queue_capacity', 'The job archive needs maintenance before more requests can be accepted.', 503);
    const now = timestamp();
    const job: GenerationJob = {
      id, schemaVersion: 1, input, state: 'queued', createdAt: now, updatedAt: now,
      attempts: 0, nextRetryAt: null, lease: null, artifacts: {}, logs: [{ at: now, state: 'queued', message: 'Request saved with a stable, versioned ID.' }],
      reservedUsd: 0, chargedUsd: 0,
    };
    ledger.jobs[id] = job;
    ledger.requests.push(now);
    return { value: ledger, result: { job, created: true } };
  });
}

export async function readJob(id: string, store: JsonStore = productionStore): Promise<GenerationJob | null> {
  if (!validJobId(id)) return null;
  return (await store.read<Ledger>(LEDGER_PATH))?.value.jobs[id] ?? null;
}
export async function listJobs(store: JsonStore = productionStore): Promise<GenerationJob[]> {
  return Object.values((await store.read<Ledger>(LEDGER_PATH))?.value.jobs ?? {}).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function acquireJob(id: string, store: JsonStore = productionStore): Promise<{ job: GenerationJob; token: string }> {
  const token = randomUUID();
  return mutateJson(store, LEDGER_PATH, freshLedger, ledger => {
    const job = requireJob(ledger, id);
    const config = generationConfig();
    if (['published', 'cancelled', 'publishing'].includes(job.state)) throw new ServiceError('job_terminal', 'This job cannot be resumed in its current state.', 409);
    if (job.state === 'needs-review') throw new ServiceError('review_required', 'This draft is ready for administrator review.', 409);
    if (job.nextRetryAt && Date.parse(job.nextRetryAt) > Date.now()) throw new ServiceError('retry_backoff', `Retry after ${job.nextRetryAt}.`, 429);
    const active = Object.values(ledger.jobs).filter(value => value.lease && Date.parse(value.lease.expiresAt) > Date.now());
    if (active.some(value => value.id === id)) throw new ServiceError('job_running', 'This job is already running.', 409);
    if (active.length >= config.maxConcurrency) throw new ServiceError('worker_busy', 'The generator is working on another lesson. Your request is saved; resume it when a worker is free.', 409);
    if (job.attempts >= config.maxAttempts) throw new ServiceError('retry_limit', 'This job has reached its retry limit. Review its logs before creating a revised request.', 409);
    job.attempts += 1;
    job.lease = { token, expiresAt: new Date(Date.now() + config.leaseMilliseconds).toISOString() };
    job.nextRetryAt = null;
    appendLog(job, job.artifacts.blueprint ? 'drafting' : 'researching', `Worker acquired attempt ${job.attempts}; completed checkpoints will be reused.`);
    return { value: ledger, result: { job, token } };
  });
}

export async function checkpoint(id: string, token: string, state: JobState, message: string,
  artifacts: GenerationJob['artifacts'] = {}, store: JsonStore = productionStore): Promise<GenerationJob> {
  return mutateJson(store, LEDGER_PATH, freshLedger, ledger => {
    const job = ownedJob(ledger, id, token);
    Object.assign(job.artifacts, artifacts);
    appendLog(job, state, message);
    if (['needs-review', 'failed', 'cancelled'].includes(state)) job.lease = null;
    else job.lease!.expiresAt = new Date(Date.now() + generationConfig().leaseMilliseconds).toISOString();
    return { value: ledger, result: job };
  });
}

export async function failJob(id: string, token: string, code: string, store: JsonStore = productionStore): Promise<void> {
  await mutateJson(store, LEDGER_PATH, freshLedger, ledger => {
    const job = ownedJob(ledger, id, token);
    appendLog(job, 'failed', `Generation paused (${code}). Saved checkpoints and budget reservations are retained.`);
    job.lease = null;
    const manual = manualResumeCodes.has(code);
    job.lastFailure = { at: job.updatedAt, code, requiresManualResume: manual };
    job.nextRetryAt = manual ? null : new Date(Date.now() + 1000 * 2 ** Math.min(job.attempts, 8)).toISOString();
    return { value: ledger, result: undefined };
  });
}

export async function cancelJob(id: string, store: JsonStore = productionStore): Promise<GenerationJob> {
  return mutateJson(store, LEDGER_PATH, freshLedger, ledger => {
    const job = requireJob(ledger, id);
    if (job.state === 'published' || job.state === 'publishing') throw new ServiceError('already_publishing', 'A submitted publication cannot be cancelled from this queue.', 409);
    appendLog(job, 'cancelled', 'Cancelled by an authenticated administrator. An already-started provider call may still be charged.');
    job.lease = null;
    return { value: ledger, result: job };
  });
}

export async function reserveCall(id: string, token: string, upperBoundUsd: number, store: JsonStore = productionStore): Promise<string> {
  if (!Number.isFinite(upperBoundUsd) || upperBoundUsd <= 0) throw new ServiceError('invalid_cost', 'The model call has no safe cost estimate.', 503);
  const reservationId = randomUUID();
  return mutateJson(store, LEDGER_PATH, freshLedger, ledger => {
    const job = ownedJob(ledger, id, token);
    const config = generationConfig();
    const day = timestamp().slice(0, 10);
    const spent = ledger.dailySpend[day] ?? 0;
    if (spent + upperBoundUsd > config.dailyBudgetUsd) throw new ServiceError('daily_budget', 'The daily generation budget has been reserved or spent.', 429);
    if (job.reservedUsd + job.chargedUsd + upperBoundUsd > config.jobBudgetUsd) throw new ServiceError('job_budget', 'This request has reached its generation cost limit.', 429);
    ledger.dailySpend[day] = spent + upperBoundUsd;
    ledger.reservations[reservationId] = { jobId: id, amount: upperBoundUsd, charged: upperBoundUsd, at: timestamp(), settled: false };
    job.reservedUsd += upperBoundUsd;
    return { value: ledger, result: reservationId };
  });
}

export async function settleCall(reservationId: string, actualUsd: number | null, store: JsonStore = productionStore): Promise<void> {
  await mutateJson(store, LEDGER_PATH, freshLedger, ledger => {
    const reservation = ledger.reservations[reservationId];
    if (!reservation || reservation.settled) return { value: ledger, result: undefined };
    const job = requireJob(ledger, reservation.jobId);
    // Unknown provider cost is kept at the full reservation; interrupted calls are never free.
    const charged = actualUsd !== null && Number.isFinite(actualUsd) && actualUsd >= 0 ? actualUsd : reservation.amount;
    const day = reservation.at.slice(0, 10);
    ledger.dailySpend[day] = Math.max(0, (ledger.dailySpend[day] ?? 0) + charged - reservation.amount);
    job.reservedUsd = Math.max(0, job.reservedUsd - reservation.amount);
    job.chargedUsd += charged;
    reservation.charged = charged;
    reservation.settled = true;
    return { value: ledger, result: undefined };
  });
}

export async function recordModelReceipt(id: string, receipt: ModelReceipt, store: JsonStore = productionStore): Promise<void> {
  await mutateJson(store, LEDGER_PATH, freshLedger, ledger => {
    const job = requireJob(ledger, id);
    job.calls = [...(job.calls ?? []), receipt];
    return { value: ledger, result: undefined };
  });
}

export async function saveArtifact(id: string, attempt: number, name: string, data: unknown, store: JsonStore = productionStore): Promise<string> {
  if (!validJobId(id) || !/^[a-z]+$/.test(name)) throw new ServiceError('invalid_artifact', 'Invalid checkpoint identifier.');
  const path = `math-explained/v1/jobs/${id}/attempt-${attempt}/${name}.json`;
  const current = await store.read(path);
  if (current) return path;
  await store.write(path, data, null);
  return path;
}

export async function loadArtifact<T>(path: string | undefined, store: JsonStore = productionStore): Promise<T | null> {
  if (!path) return null;
  if (!/^math-explained\/v1\/jobs\/job_[a-f0-9]{28}\/attempt-\d+\/[a-z]+\.json$/.test(path)) throw new ServiceError('invalid_artifact', 'Invalid checkpoint path.');
  return (await store.read<T>(path))?.value ?? null;
}

export async function recordPublication(id: string, publication: NonNullable<GenerationJob['publication']>, store: JsonStore = productionStore): Promise<GenerationJob> {
  return mutateJson(store, LEDGER_PATH, freshLedger, ledger => {
    const job = requireJob(ledger, id);
    if (job.state !== 'needs-review' && job.state !== 'publishing') throw new ServiceError('review_required', 'Only reviewed drafts can enter publication.', 409);
    job.publication = publication;
    appendLog(job, 'publishing', 'A controlled pull request is open. Production publication requires review, passing CI, and merge.');
    return { value: ledger, result: job };
  });
}

export async function confirmPublication(id: string, mergedAt: string, store: JsonStore = productionStore): Promise<GenerationJob> {
  return mutateJson(store, LEDGER_PATH, freshLedger, ledger => {
    const job = requireJob(ledger, id);
    if (!job.publication || job.state !== 'publishing') throw new ServiceError('not_publishing', 'This job has no publication awaiting verification.', 409);
    job.publication.mergedAt = mergedAt;
    appendLog(job, 'published', 'Pull request merge and the permanent production HTML route have both been verified.');
    return { value: ledger, result: job };
  });
}

export function jobForClient(job: GenerationJob): Omit<GenerationJob, 'lease'> & { canResume: boolean; requiresManualResume: boolean } {
  const { lease: _lease, ...result } = job;
  if (result.approval) result.approval = { ...result.approval, claim: undefined };
  return { ...result, canResume: canResumeJob(job), requiresManualResume: requiresManualResume(job) };
}
