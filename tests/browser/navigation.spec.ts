import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdir } from 'node:fs/promises';
import { documentHasHorizontalOverflow, lessons } from './helpers';

test('homepage grade filters include lessons outside the featured set', async ({ page }) => {
  await page.goto('/');
  for (const grade of [0, 1]) {
    const matching = lessons.filter(lesson => lesson.grades.includes(grade));
    expect(matching.length).toBeGreaterThan(0);
    await page.getByRole('combobox', { name: 'Grade', exact: true }).selectOption(String(grade));
    await expect(page.locator('.lesson-preview')).toHaveCount(Math.min(6, matching.length));
    await expect(page.getByRole('heading', { name: 'This question needs another explanation.', exact: true })).toHaveCount(0);
    for (const lesson of matching.slice(0,6)) await expect(page.locator(`.lesson-preview[href="${lesson.route}"]`)).toBeVisible();
  }
});

test('library search, grade selection, empty results and direct lesson navigation work', async ({ page }) => {
  await page.goto('/topics/');
  await expect(page.getByRole('heading', { name: 'The lesson library.', exact: true })).toBeVisible();
  const search = page.getByRole('searchbox');
  const target = lessons[0]!;
  await search.fill(target.title);
  await expect(page.locator('.lesson-preview').filter({ has: page.getByRole('heading', { name: target.title, exact: true }) })).toBeVisible();
  await search.fill('no-such-mathematical-idea-123456');
  await expect(page.getByRole('heading', { name: 'This question needs another explanation.' })).toBeVisible();
  await page.getByRole('button', { name: 'Show all explanations', exact: true }).click();
  await expect(page.locator('.lesson-preview')).toHaveCount(lessons.length);
  await page.getByRole('combobox', { name: 'Grade', exact: true }).selectOption(String(target.grades[0]));
  await expect(page.locator('.lesson-preview')).toHaveCount(lessons.filter((l) => l.grades.includes(target.grades[0]!)).length);
  await page.locator(`a[href="${target.route}"]`).first().click();
  await expect(page).toHaveURL(new RegExp(target.route.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'));
  await expect(page.getByRole('heading', { name: target.title, exact: true })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'The lesson library.', exact: true })).toBeVisible();
});

test('all internal lesson links and shared assets resolve', async ({ request, page }) => {
  const urls = new Set<string>(['/', '/topics/', '/curriculum/', '/generate/', '/admin/', '/runtime/styles.css', '/runtime/lesson.js', '/sitemap.xml', '/robots.txt']);
  for (const lesson of lessons) {
    await page.goto(lesson.route);
    const links = await page.locator('a[href]').evaluateAll((anchors) => anchors.map((a) => a.getAttribute('href')!).filter((href) => href.startsWith('/') && !href.startsWith('//')));
    links.forEach((link) => urls.add(link));
  }
  for (const url of urls) { const response = await request.get(url); expect(response.status(), url).toBe(200); }
});

test('privileged generation and publishing reject anonymous writes', async ({ request }) => {
  for (const endpoint of ['/api/generate', '/api/jobs/example/publish', '/api/publisher/next', '/api/publisher/report']) {
    const response = await request.post(endpoint, { data: { prompt: 'Explain equivalent fractions.', ...(endpoint === '/api/generate' ? { force: true } : {}) } });
    expect([400, 401, 403, 404, 503], endpoint).toContain(response.status());
    expect(response.status()).not.toBe(200);
  }
});

test('an existing explanation is found through the public request form', async ({ page }) => {
  await page.goto('/generate/');
  await page.getByRole('button', { name: 'Why are equivalent fractions equal?', exact: true }).click();
  await page.getByRole('button', { name: 'Find or create an explanation', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ready to open.', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Equivalent fractions', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Equivalent fractions', exact: true })).toBeVisible();
});

for (const route of ['/', '/topics/', '/curriculum/', '/generate/', '/admin/']) {
  test(`navigation accessibility and reflow ${route}`, async ({ page }) => {
    for (const viewport of [{ width: 1440, height: 1000 }, { width: 768, height: 1024 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(viewport); await page.goto(route);
      await expect(page.getByRole('main')).toBeVisible();
      expect(await documentHasHorizontalOverflow(page)).toBe(false);
      const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      expect(axe.violations.filter((v) => ['serious', 'critical'].includes(v.impact ?? '') || v.id === 'color-contrast').map((v) => ({ id: v.id, help: v.help, targets: v.nodes.map((n) => n.target) }))).toEqual([]);
      if (process.env.CAPTURE_SCREENSHOTS === '1') {
        await mkdir('test-results/screenshots', { recursive: true });
        await page.screenshot({ path: `test-results/screenshots/navigation-${route === '/' ? 'home' : route.replaceAll('/', '')}-${viewport.width}.png`, fullPage: route !== '/curriculum/', animations: 'disabled' });
      }
    }
  });
}
