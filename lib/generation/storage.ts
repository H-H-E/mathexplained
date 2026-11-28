import { get, put, BlobPreconditionFailedError } from '@vercel/blob';
import { ServiceError } from './errors';

export interface JsonSnapshot<T> { value: T; etag: string }
export interface JsonStore {
  read<T>(path: string): Promise<JsonSnapshot<T> | null>;
  write<T>(path: string, value: T, expectedEtag: string | null): Promise<string>;
}

export class VersionConflict extends Error {}

export class BlobJsonStore implements JsonStore {
  async read<T>(path: string): Promise<JsonSnapshot<T> | null> {
    const response = await get(path, { access: 'private', useCache: false });
    if (!response) return null;
    if (response.statusCode !== 200 || !response.stream) throw new ServiceError('storage_read_failed', 'The saved job could not be loaded.', 503);
    return { value: await new Response(response.stream).json() as T, etag: response.blob.etag };
  }

  async write<T>(path: string, value: T, expectedEtag: string | null): Promise<string> {
    try {
      const blob = await put(path, JSON.stringify(value), {
        access: 'private', addRandomSuffix: false, contentType: 'application/json',
        allowOverwrite: expectedEtag !== null,
        ...(expectedEtag ? { ifMatch: expectedEtag } : {}),
        // Blob requires a minimum 60-second TTL. All reads explicitly bypass its cache.
        cacheControlMaxAge: 60,
      });
      return blob.etag;
    } catch (error) {
      if (error instanceof BlobPreconditionFailedError || (error instanceof Error && /already exists|precondition/i.test(error.message))) throw new VersionConflict();
      throw error;
    }
  }
}

export async function mutateJson<T, R>(store: JsonStore, path: string, initial: () => T,
  mutate: (value: T) => { value: T; result: R }, maximumAttempts = 8): Promise<R> {
  for (let attempt = 0; attempt < maximumAttempts; attempt++) {
    const current = await store.read<T>(path);
    const next = mutate(current?.value ?? initial());
    try { await store.write(path, next.value, current?.etag ?? null); return next.result; }
    catch (error) {
      if (!(error instanceof VersionConflict)) throw error;
      if (attempt === maximumAttempts - 1) throw new ServiceError('storage_busy', 'Another job is updating the queue. Please retry shortly.', 409);
      await new Promise(resolve => setTimeout(resolve, Math.min(20 * 2 ** attempt, 400) + Math.random() * 30));
    }
  }
  throw new ServiceError('storage_busy', 'The queue is busy.', 409);
}

export const productionStore = new BlobJsonStore();
