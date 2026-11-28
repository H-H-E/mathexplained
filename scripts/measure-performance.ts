import fs from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { chromium } from '@playwright/test';
import { getLessons } from '../lib/content/catalog';

const origin = 'http://127.0.0.1:3001';
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', '3001'], { stdio: 'ignore' });
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
try {
  let ready = false;
  for (let attempt = 0; attempt < 80; attempt++) {
    if (server.exitCode !== null) throw new Error('The production performance server stopped.');
    try { ready = (await fetch(origin, { signal: AbortSignal.timeout(1000) })).ok; } catch { /* Wait for the production server. */ }
    if (ready) break;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  if (!ready) throw new Error('The production performance server did not become ready.');
  browser = await chromium.launch();
  const measurements = [];
  for (const kind of ['fraction-bars', 'derivative', 'distribution']) {
    const lesson = getLessons().find(candidate => candidate.scene.kind === kind)!;
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const session = await context.newCDPSession(page);
    await session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await session.send('Network.enable');
    await session.send('Network.setCacheDisabled', { cacheDisabled: true });
    await session.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1_600_000 / 8, uploadThroughput: 750_000 / 8, connectionType: 'cellular4g' });
    await page.goto(origin + lesson.route, { waitUntil: 'networkidle' });
    await page.locator('.reveal-steps').first().waitFor({ state: 'visible' });
    const before = await page.locator('#scene-summary').innerText();
    const start = await page.evaluate(() => performance.now());
    await page.getByRole('button', { name: 'One step', exact: true }).click();
    await page.waitForFunction(previous => document.getElementById('scene-summary')?.textContent !== previous, before);
    const result = await page.evaluate(started => {
      const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
      const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
      return {
        firstContentfulPaintMs: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null,
        domContentLoadedMs: navigation.domContentLoadedEventEnd,
        encodedDocumentBytes: navigation.encodedBodySize,
        encodedAssetBytes: resources.reduce((total, entry) => total + entry.encodedBodySize, 0),
        javascriptBytes: resources.filter(entry => new URL(entry.name).pathname.endsWith('.js')).reduce((total, entry) => total + entry.encodedBodySize, 0),
        interactionRoundTripMs: performance.now() - started,
      };
    }, start);
    if (result.firstContentfulPaintMs === null || result.javascriptBytes > 100_000 || result.encodedDocumentBytes + result.encodedAssetBytes > 1_000_000) throw new Error(`Mobile delivery budget failed for ${lesson.id}.`);
    measurements.push({ lessonId: lesson.id, route: lesson.route, ...result });
    await context.close();
  }
  await fs.mkdir('test-results', { recursive: true });
  await fs.writeFile('test-results/mobile-performance.json', JSON.stringify({ schemaVersion: 1, measuredAt: new Date().toISOString(), environment: 'GitHub Actions Chromium; simulated mobile conditions, not physical device certification', viewport: { width: 390, height: 844 }, cpuSlowdown: 4, network: { latencyMs: 150, downloadBitsPerSecond: 1_600_000, uploadBitsPerSecond: 750_000, cache: 'disabled' }, measurements }, null, 2) + '\n');
  console.log(JSON.stringify({ mobilePerformance: measurements }));
} finally {
  await browser?.close();
  server.kill('SIGTERM');
}
