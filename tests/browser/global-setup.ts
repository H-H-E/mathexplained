import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { hashValue } from '../../lib/curriculum/ingest';
import { lessons } from './helpers';
import { browserBuildFingerprint } from '../../lib/curriculum/browser-fingerprint';

export default async function globalSetup() {
  const snapshot = JSON.parse(await readFile('content/source/snapshot.json', 'utf8'));
  await mkdir('test-results', { recursive: true });
  await rm('test-results/screenshots', { recursive: true, force: true });
  await writeFile('test-results/browser-inputs.json', JSON.stringify({ schemaVersion: 1, sourceCommit: snapshot.commit, buildFingerprint: await browserBuildFingerprint(process.cwd()), screenshotsEnabled: process.env.CAPTURE_SCREENSHOTS === '1', capturedAt: new Date().toISOString(), baseUrl: process.env.BASE_URL || process.env.PLAYWRIGHT_BASE_URL || 'http://127.0.0.1:3000', lessons: lessons.map((lesson) => ({ id: lesson.id, route: lesson.route, contentHash: hashValue(lesson) })) }, null, 2) + '\n');
}
