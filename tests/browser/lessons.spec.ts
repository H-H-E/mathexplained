import { expect, test } from '@playwright/test';
import { lessons, lessonTestKey, waitForLessonRuntime } from './helpers';
import { parameterSpecs } from '../../lib/scenes/specs';
import { hashValue } from '../../lib/curriculum/ingest';

test.describe('Every independently addressable explanation', () => {
  for (const lesson of lessons) {
    test(lessonTestKey(lesson.id, 'nojs'), async ({ browser, baseURL }) => {
      const context = await browser.newContext({ javaScriptEnabled: false, baseURL, viewport: { width: 1440, height: 1000 } });
      const page = await context.newPage();
      try {
        const response = await page.goto(lesson.route);
        expect(response?.status()).toBe(200);
        await expect(page.getByRole('heading', { name: lesson.title, exact: true })).toBeVisible();
        await expect(page.locator('#scene-image svg')).toHaveAttribute('role', 'img');
        await expect(page.locator('#scene-image svg desc')).not.toBeEmpty();
        await expect(page.locator('#scene-summary')).not.toBeEmpty();
        await expect(page.locator('.worked-example')).toHaveCount(lesson.workedExamples.length);
        await expect(page.locator('.practice-item')).toHaveCount(lesson.practice.length);
        await expect(page.locator('noscript .noscript-note')).toBeVisible();
        await expect(page.locator('noscript .noscript-note')).toContainText('readable without JavaScript');
        const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
        expect(canonical).toMatch(/^https:\/\//);
        expect(canonical?.endsWith(lesson.route)).toBe(true);
        await expect(page.locator('meta[name="math-lesson-content-hash"]')).toHaveAttribute('content', hashValue(lesson));
        const broken = await page.locator('a[href]').evaluateAll((anchors) => anchors.map((a) => a.getAttribute('href')!).filter((href) => href.startsWith('#') && !document.getElementById(href.slice(1))));
        expect(broken).toEqual([]);
      } finally { await context.close(); }
    });

    test(lessonTestKey(lesson.id, 'functional'), async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      const response = await page.goto(lesson.route);
      expect(response?.status()).toBe(200);
      await waitForLessonRuntime(page);
      const originalSummary = await page.locator('#scene-summary').innerText();
      const originalSvg = await page.locator('#scene-image').innerHTML();
      const slider = page.locator('[data-parameter]').first();
      const value = Number(await slider.inputValue()), max = Number(await slider.getAttribute('max'));
      await slider.focus();
      await slider.press(value < max ? 'ArrowRight' : 'ArrowLeft');
      await expect(page.locator('#scene-summary')).not.toHaveText(originalSummary);
      expect(await page.locator('#scene-image').innerHTML()).not.toBe(originalSvg);
      await page.getByRole('button', { name: 'Reset model', exact: true }).click();
      await expect(page.locator('#scene-summary')).toHaveText(originalSummary);

      await page.getByText('Read the same model as a table', { exact: true }).click();
      await expect(page.getByRole('table')).toBeVisible();
      const animatedKey = lesson.scene.kind === 'fraction-bars' ? 'scale' : lesson.scene.kind === 'derivative' ? 'h' : lesson.scene.kind === 'riemann' ? 'n' : Object.keys(parameterSpecs[lesson.scene.kind])[0]!;
      await page.locator(`[data-parameter="${animatedKey}"]`).press(lesson.scene.kind === 'derivative' ? 'End' : 'Home');
      const beforeStep = await page.locator('#scene-summary').innerText();
      await page.getByRole('button', { name: 'One step', exact: true }).click();
      await expect(page.locator('#scene-summary')).not.toHaveText(beforeStep);
      await page.getByRole('button', { name: 'Play changes', exact: true }).click();
      await expect(page.locator('#play-model')).toHaveAttribute('aria-pressed', 'true');
      await page.getByRole('button', { name: 'Pause', exact: true }).click();
      await expect(page.locator('#play-model')).toHaveAttribute('aria-pressed', 'false');
      await page.getByRole('button', { name: 'Reset model', exact: true }).click();
      await expect(page.locator('#scene-summary')).toHaveText(originalSummary);

      const item = lesson.practice[0]!;
      const form = page.locator(`[data-practice="${item.id}"]`), input = form.locator('input'), feedback = page.locator(`#feedback-${item.id}`);
      await input.fill(''); await form.getByRole('button').click();
      await expect(feedback).toContainText('Add an answer');
      await input.fill('1/0'); await form.getByRole('button').click();
      await expect(feedback).toContainText('valid expression');
      await input.fill(String(item.answer + Math.max(1, Math.abs(item.answer)))); await form.getByRole('button').click();
      await expect(feedback).toContainText('Not quite yet');
      await input.fill(`(${item.answer})*2/2`); await form.getByRole('button').click();
      await expect(feedback).toContainText('right');
      await expect(feedback).toHaveClass(/(?:^|\s)correct(?:\s|$)/);
      await expect(feedback).toContainText(item.explanation);

      const steps = page.locator('.worked-example').first().locator('ol li');
      await page.locator('.reveal-steps').first().click();
      await expect(steps.first()).toBeVisible();
      if (lesson.workedExamples[0]!.steps.length > 1) {
        await expect(steps.nth(1)).toBeHidden();
        await page.locator('.reveal-steps').first().click();
        await expect(steps.nth(1)).toBeVisible();
      }
      await page.reload(); await waitForLessonRuntime(page);
      await expect(page.locator('#scene-summary')).toHaveText(originalSummary);
      expect(errors).toEqual([]);
    });
  }
});
