import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { browserBuildFingerprint, fingerprintPaths, qualifyBrowserEvidence } from '../../lib/curriculum/browser-fingerprint';
import type { UnitEvidence } from '../../lib/curriculum/types';

test('changing delivered HTML, CSS, or screenshot bytes invalidates browser evidence', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'math-browser-proof-'));
  try {
    for (const directory of ['public/runtime','public/lessons','test-results/screenshots']) await mkdir(path.join(root,directory),{recursive:true});
    await writeFile(path.join(root,'public/runtime/styles.css'),'body{color:black}');
    await writeFile(path.join(root,'public/lessons/index.html'),'<h1>Original</h1>');
    await writeFile(path.join(root,'test-results/screenshots/model.png'),'first captured bytes');
    const build = await browserBuildFingerprint(root), screenshots = (await fingerprintPaths(root,['test-results/screenshots'])).hash;
    const proof: UnitEvidence = {lessonId:'test',contentHash:'a'.repeat(64), browser:{status:'passed',buildFingerprint:build,screenshotFingerprint:screenshots,reportHash:'b'.repeat(64)}};
    assert(qualifyBrowserEvidence([proof],build,screenshots)[0]?.browser);
    await writeFile(path.join(root,'public/runtime/styles.css'),'body{color:white}');
    assert.equal(qualifyBrowserEvidence([proof],await browserBuildFingerprint(root),screenshots)[0]?.browser,undefined);
    await writeFile(path.join(root,'public/runtime/styles.css'),'body{color:black}');
    await writeFile(path.join(root,'public/lessons/index.html'),'<h1>Changed</h1>');
    assert.equal(qualifyBrowserEvidence([proof],await browserBuildFingerprint(root),screenshots)[0]?.browser,undefined);
    await writeFile(path.join(root,'public/lessons/index.html'),'<h1>Original</h1>');
    await writeFile(path.join(root,'test-results/screenshots/model.png'),'replaced capture');
    assert.equal(qualifyBrowserEvidence([proof],build,(await fingerprintPaths(root,['test-results/screenshots'])).hash)[0]?.browser,undefined);
    assert.equal(qualifyBrowserEvidence([{...proof,browser:{status:'passed'}}],build)[0]?.browser,undefined);
  } finally { await rm(root,{recursive:true,force:true}); }
});
