import { createHash, randomUUID } from 'node:crypto';
import { ServiceError } from '../generation/errors';
import { type GenerationJob, type Ledger, LEDGER_PATH, freshLedger } from '../generation/jobs';
import { type JsonStore, mutateJson, productionStore } from '../generation/storage';

export function artifactHash(lesson: unknown): string { return createHash('sha256').update(JSON.stringify(lesson)).digest('hex'); }

export async function approvePublication(id: string, draftHash: string, reviewNote: string, store: JsonStore = productionStore): Promise<GenerationJob> {
  if (!/^[a-f0-9]{64}$/.test(draftHash) || reviewNote.trim().length < 12) throw new ServiceError('review_note_required', 'Record what you checked before approving publication.');
  return mutateJson(store, LEDGER_PATH, freshLedger, ledger => {
    const job = ledger.jobs[id];
    if (!job) throw new ServiceError('job_not_found', 'The generation job does not exist.', 404);
    if (job.state === 'publishing' && job.approval?.draftHash === draftHash) return { value: ledger, result: job };
    if (job.state !== 'needs-review') throw new ServiceError('draft_not_ready', 'Only a completed draft awaiting review can be approved.', 409);
    const now = new Date().toISOString();
    job.approval = { at: now, draftHash, reviewNote: reviewNote.trim().slice(0, 1500) };
    job.state = 'publishing';
    job.updatedAt = now;
    job.logs.push({ at: now, state: 'publishing', message: 'Administrator approved this exact draft for a pull request. CI and a reviewed merge still gate production.' });
    return { value: ledger, result: job };
  });
}

export async function claimPublication(worker: string, store: JsonStore = productionStore): Promise<{ job: GenerationJob; claimId: string } | null> {
  const claimId = randomUUID();
  return mutateJson<Ledger, { job: GenerationJob; claimId: string } | null>(store, LEDGER_PATH, freshLedger, ledger => {
    const job = Object.values(ledger.jobs).filter(value => value.state === 'publishing' && value.approval && !value.publication
      && (!value.approval.claim || Date.parse(value.approval.claim.expiresAt) < Date.now()))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
    if (!job) return { value: ledger, result: null };
    job.approval!.claim = { id: claimId, worker, expiresAt: new Date(Date.now() + 12 * 60_000).toISOString() };
    job.updatedAt = new Date().toISOString();
    job.logs.push({ at: job.updatedAt, state: 'publishing', message: 'A verified GitHub Actions run claimed the approved draft.' });
    return { value: ledger, result: { job, claimId } };
  });
}

export async function reportPublication(input: { jobId: string; claimId: string; worker: string; draftHash: string;
  publication?: NonNullable<GenerationJob['publication']>; errorCode?: string }, store: JsonStore = productionStore): Promise<GenerationJob> {
  return mutateJson(store, LEDGER_PATH, freshLedger, ledger => {
    const job = ledger.jobs[input.jobId];
    if (!job?.approval?.claim || job.approval.claim.id !== input.claimId || job.approval.claim.worker !== input.worker
      || job.approval.draftHash !== input.draftHash) throw new ServiceError('claim_rejected', 'The publishing claim does not match this approved draft.', 409);
    if (input.publication) {
      if (input.publication.branch !== `lessons/${job.id}` || input.publication.pullRequestUrl !== `https://github.com/H-H-E/mathexplained/pull/${input.publication.pullRequestNumber}`
        || !/^[a-f0-9]{40}$/.test(input.publication.commitSha)) throw new ServiceError('publication_rejected', 'The publication report has invalid repository coordinates.');
      job.publication = input.publication;
      job.approval.lastError = undefined;
    } else {
      job.approval.lastError = (input.errorCode ?? 'workflow_failed').replace(/[^a-z0-9_-]/gi, '').slice(0, 80);
      job.approval.claim.expiresAt = new Date(Date.now() + 5 * 60_000).toISOString();
    }
    job.updatedAt = new Date().toISOString();
    job.logs.push({ at: job.updatedAt, state: 'publishing', message: input.publication ? 'Pull request created. Awaiting CI, review, merge, and a verified production route.' : `Publication attempt needs retry (${job.approval.lastError}).` });
    return { value: ledger, result: job };
  });
}
