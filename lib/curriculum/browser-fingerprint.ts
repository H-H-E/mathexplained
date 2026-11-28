import { createHash } from 'node:crypto';
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import type { UnitEvidence } from './types';

/** Hash the delivered HTML/assets and the source of the Next-rendered pages. */
export async function fingerprintPaths(root: string, paths: string[]): Promise<{ hash: string; files: string[] }> {
  const files: string[] = [];
  async function visit(relative: string) {
    let information;
    try { information = await stat(path.join(root, relative)); } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return; throw error; }
    if (information.isDirectory()) {
      for (const entry of (await readdir(path.join(root, relative), { withFileTypes: true })).sort((a,b) => a.name.localeCompare(b.name))) {
        if (!entry.isSymbolicLink()) await visit(path.posix.join(relative, entry.name));
      }
    } else if (information.isFile()) files.push(relative);
  }
  for (const relative of paths) await visit(relative);
  files.sort();
  const hash = createHash('sha256');
  for (const relative of files) { const bytes = await readFile(path.join(root, relative)); hash.update(relative).update('\0').update(createHash('sha256').update(bytes).digest('hex')).update('\n'); }
  return { hash: hash.digest('hex'), files };
}

export async function browserBuildFingerprint(root: string): Promise<string> {
  const result = await fingerprintPaths(root, ['app', 'components', 'lib', 'public/runtime', 'public/lessons', 'public/fonts', 'public/favicon.svg', 'scripts/export-html.ts', 'scripts/browser-evidence.ts', 'tests/browser', 'playwright.config.ts', 'package.json', 'package-lock.json', 'next.config.ts']);
  return result.hash;
}

/** Archived captures may be absent locally, but any present replacement must match. */
export function qualifyBrowserEvidence(evidence: UnitEvidence[], buildFingerprint: string, screenshotFingerprint?: string): UnitEvidence[] {
  return evidence.map(unit => {
    if (!unit.browser) return unit;
    const current = unit.browser.buildFingerprint === buildFingerprint && /^[a-f0-9]{64}$/.test(unit.browser.reportHash ?? '') && /^[a-f0-9]{64}$/.test(unit.browser.screenshotFingerprint ?? '') && (!screenshotFingerprint || unit.browser.screenshotFingerprint === screenshotFingerprint);
    if (current) return unit;
    const { browser: _browser, publication: _publication, ...remaining } = unit;
    return remaining;
  });
}
