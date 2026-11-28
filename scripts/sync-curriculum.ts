import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildManifest } from '../lib/curriculum/ingest';
import { browserBuildFingerprint, fingerprintPaths, qualifyBrowserEvidence } from '../lib/curriculum/browser-fingerprint';
import type { CurriculumManifest, LessonInput, MathPack, Snapshot, UnitEvidence } from '../lib/curriculum/types';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = path.join(root, 'content/source');
const files = [
  ['src/atlas/data/math/math-pack.json', 'math-pack.json'],
  ['src/atlas/data/math/crosswalk.json', 'crosswalk.json'],
  ['src/atlas/core/types.ts', 'core/types.ts'],
  ['src/atlas/core/validate.ts', 'core/validate.ts'],
  ['docs/ONTOLOGY.md', 'ONTOLOGY.md'],
  ['docs/DATA-PROVENANCE.md', 'DATA-PROVENANCE.md'],
] as const;
const digest = (text: string | Buffer) => createHash('sha256').update(text).digest('hex');
const args = process.argv.slice(2);
const arg = (flag: string): string | undefined => {
  const i = args.indexOf(flag);
  if (i < 0) return undefined;
  const value = args[i + 1];
  if (!value || value.startsWith('--')) throw new Error(`${flag} needs a value`);
  return value;
};
const json = async <T>(file: string): Promise<T> => JSON.parse(await readFile(file, 'utf8')) as T;
async function optionalJson<T>(file: string, fallback: T): Promise<T> {
  try { return await json<T>(file); } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return fallback; throw error; }
}
async function atomicWrite(file: string, content: string) {
  await mkdir(path.dirname(file), { recursive: true });
  try { if (await readFile(file, 'utf8') === content) return; } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  const temporary = `${file}.${process.pid}.tmp`;
  await writeFile(temporary, content, { flag: 'wx' });
  await rename(temporary, file);
}
async function collectLessons(directory: string): Promise<LessonInput[]> {
  let entries;
  try { entries = await readdir(directory, { withFileTypes: true }); } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []; throw error; }
  const lessons: LessonInput[] = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const filename = path.join(directory, entry.name);
    if (entry.isDirectory()) lessons.push(...await collectLessons(filename));
    else if (entry.isFile() && entry.name.endsWith('.json')) {
      const content = await json<LessonInput | LessonInput[]>(filename);
      lessons.push(...(Array.isArray(content) ? content : [content]));
    }
  }
  return lessons;
}
async function readUpstream(old: Snapshot): Promise<{ snapshot: Snapshot; contents: Map<string, string> } | null> {
  const checkout = arg('--source-dir');
  const fromGitHub = args.includes('--fetch');
  if (!checkout && !fromGitHub) return null;
  if (checkout && fromGitHub) throw new Error('Choose --source-dir or --fetch, not both.');
  let commit = arg('--source-commit');
  const contents = new Map<string, string>();
  if (checkout) {
    const absolute = path.resolve(checkout);
    commit ??= execFileSync('git', ['-C', absolute, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error('Cannot determine a valid source commit.');
    for (const [upstreamPath, localPath] of files) contents.set(localPath, await readFile(path.join(absolute, upstreamPath), 'utf8'));
  } else {
    const token = process.env.CURRICULUM_GITHUB_TOKEN ?? process.env.GITHUB_TOKEN;
    if (!token) throw new Error('Private upstream sync needs CURRICULUM_GITHUB_TOKEN with read-only contents access, or a local --source-dir checkout.');
    const api = 'https://api.github.com/repos/H-H-E/curriculum-atlas';
    async function get(url: string, raw = false): Promise<string> {
      const response = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, signal: AbortSignal.timeout(30000), redirect: 'error' });
      if (!response.ok) throw new Error(`Upstream read failed with HTTP ${response.status}; credentials are never logged.`);
      const body = await response.text();
      if (body.length > 5_000_000) throw new Error('Upstream file exceeds the bounded snapshot size.');
      return body;
    }
    if (!commit) commit = JSON.parse(await get(`${api}/commits/main`)).sha as string;
    if (!commit || !/^[0-9a-f]{40}$/.test(commit)) throw new Error('GitHub did not return a valid source commit.');
    await Promise.all(files.map(async ([upstreamPath, localPath]) => {
      contents.set(localPath, await get(`${api}/contents/${upstreamPath}?ref=${commit}`, true));
    }));
  }
  const snapshot: Snapshot = {
    schemaVersion: 1, repository: 'H-H-E/curriculum-atlas', commit, retrievedAt: new Date().toISOString(),
    method: checkout ? 'Read-only local checkout at pinned commit' : 'GitHub REST contents API at pinned commit', rights: old.rights,
    files: files.map(([upstreamPath, localPath]) => ({ upstreamPath, localPath, sha256: digest(contents.get(localPath)!) })),
  };
  if (snapshot.commit === old.commit && snapshot.files.every((file) => old.files.find((f) => f.localPath === file.localPath)?.sha256 === file.sha256)) return null;
  return { snapshot, contents };
}

await mkdir(path.join(root, '.cache'), { recursive: true });
const lock = path.join(root, '.cache/curriculum-sync.lock');
try { await mkdir(lock); } catch (error) {
  if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw new Error('A curriculum sync is already running. If a process was interrupted, inspect and remove .cache/curriculum-sync.lock before retrying.');
  throw error;
}
try {
  const previous = await optionalJson<CurriculumManifest | undefined>(path.join(root, 'content/manifest.json'), undefined);
  const old = await json<Snapshot>(path.join(sourceDir, 'snapshot.json'));
  const upstream = await readUpstream(old);
  const snapshot = upstream?.snapshot ?? old;
  const pack = upstream ? JSON.parse(upstream.contents.get('math-pack.json')!) as MathPack : await json<MathPack>(path.join(sourceDir, 'math-pack.json'));
  if (!upstream) for (const file of snapshot.files) {
    if (digest(await readFile(path.join(sourceDir, file.localPath))) !== file.sha256) throw new Error(`Source snapshot checksum failed: ${file.localPath}`);
  }
  const lessons = await collectLessons(path.join(root, 'content/lessons'));
  const reports = await optionalJson<{ schemaVersion: number; units: UnitEvidence[] }>(path.join(root, 'content/verification.json'), { schemaVersion: 1, units: [] });
  if (reports.schemaVersion !== 1 || !Array.isArray(reports.units)) throw new Error('Unsupported verification report schema.');
  const captures = await fingerprintPaths(root, ['test-results/screenshots']);
  const qualifiedReports = qualifyBrowserEvidence(reports.units, await browserBuildFingerprint(root), captures.files.length ? captures.hash : undefined);
  const manifest = buildManifest(pack, snapshot, lessons, previous, qualifiedReports);
  if (upstream) {
    for (const [localPath, content] of upstream.contents) await atomicWrite(path.join(sourceDir, localPath), content);
    await atomicWrite(path.join(sourceDir, 'snapshot.json'), `${JSON.stringify(snapshot, null, 2)}\n`);
  }
  await atomicWrite(path.join(root, 'content/manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  const lightweight = { schemaVersion: 1, sourceCommit: snapshot.commit, courses: manifest.courses, concepts: manifest.concepts.map(({ id, title, aliases, grades, domain, domainLabel, courseId, prerequisites, recommendedPreparation, parentConceptIds, childConceptIds, units, status }) => ({ id, title, aliases, grades, domain, domainLabel, courseId, prerequisites, recommendedPreparation, parentConceptIds, childConceptIds, units, status })), units: manifest.units.filter((u) => u.kind === 'authored-lesson').map(({ id, title, route, sourceConceptIds, status }) => ({ id, title, route, sourceConceptIds, status })), coverage: manifest.coverage };
  await atomicWrite(path.join(root, 'content/curriculum-index.json'), `${JSON.stringify(lightweight)}\n`);
  console.log(JSON.stringify({ sourceCommit: snapshot.commit, ...manifest.coverage, conceptsNotYetCovered: manifest.coverage.conceptsNotYetCovered.length, diagnostics: manifest.diagnostics }, null, 2));
} finally { await rm(lock, { recursive: true, force: true }); }
