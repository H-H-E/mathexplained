import test from 'node:test';
import assert from 'node:assert/strict';
import type { get, put } from '@vercel/blob';
import { BlobJsonStore, mutateJson } from '../../lib/generation/storage';
import { ServiceError } from '../../lib/generation/errors';

function responseFor(value: unknown, etag: string): NonNullable<Awaited<ReturnType<typeof get>>> {
  return { statusCode: 200, stream: new Response(JSON.stringify(value)).body!, headers: new Headers({ etag }),
    blob: { url: 'https://test.private.blob.vercel-storage.com/ledger.json', downloadUrl: 'https://test.private.blob.vercel-storage.com/ledger.json?download=1',
      pathname: 'ledger.json', contentType: 'application/json', contentDisposition: '', cacheControl: '', size: 4096, uploadedAt: new Date(), etag } };
}

test('large JSON updates request the uncompressed representation and preserve a usable CAS ETag', async () => {
  let value = { padding: 'x'.repeat(4096), updates: 0 }, etag = '"version-1"';
  const sdk: { get: typeof get; put: typeof put } = {
    get: async (_path, options) => {
      assert.equal(options.useCache, false);
      const identity = new Headers(options.headers).get('accept-encoding') === 'identity';
      return responseFor(value, identity ? etag : `W/${etag}`);
    },
    put: async (_path, data, options) => {
      assert.equal(options.ifMatch, etag);
      assert.equal(options.allowOverwrite, true);
      value = JSON.parse(String(data));
      etag = `"version-${value.updates + 1}"`;
      return { url: 'https://test.private.blob.vercel-storage.com/ledger.json', downloadUrl: '', pathname: 'ledger.json',
        contentType: 'application/json', contentDisposition: '', etag };
    },
  };
  const store = new BlobJsonStore(sdk);
  for (let i = 0; i < 3; i++) await mutateJson(store, 'ledger.json', () => value, current => ({ value: { ...current, updates: current.updates + 1 }, result: undefined }));
  assert.equal((await store.read<typeof value>('ledger.json'))?.value.updates, 3);
});

test('missing or weak Blob versions fail closed without a write', async () => {
  for (const etag of ['', 'W/"compressed"', 'w/"compressed"']) {
    let writes = 0;
    const store = new BlobJsonStore({ get: async () => responseFor({ saved: true }, etag), put: async () => { writes++; throw new Error('Unexpected write'); } });
    await assert.rejects(() => mutateJson(store, 'ledger.json', () => ({}), current => ({ value: current, result: undefined })),
      error => error instanceof ServiceError && error.code === 'storage_version_invalid');
    assert.equal(writes, 0);
  }
});
