import { mkdir } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { sceneKinds } from '../../lib/scenes/specs';
import { documentHasHorizontalOverflow, representatives, waitForLessonRuntime } from './helpers';

const viewports = [
  { name: 'desktop', width: 1440, height: 1000 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 390, height: 844 },
] as const;

test('coverage includes a real lesson for all 16 mathematical models', () => { expect(new Set(representatives.map((l) => l.scene.kind)).size).toBe(sceneKinds.length); });

for (const lesson of representatives) for (const viewport of viewports) {
  test(`accessibility:${lesson.scene.kind}:${viewport.name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto(lesson.route);
    await waitForLessonRuntime(page);
    expect(await documentHasHorizontalOverflow(page)).toBe(false);
    const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    const failures = axe.violations.filter((v) => ['critical', 'serious'].includes(v.impact ?? '') || v.id === 'color-contrast');
    expect(failures.map((v) => ({ id: v.id, impact: v.impact, targets: v.nodes.map((n) => n.target), help: v.help }))).toEqual([]);
    const sliders = page.getByRole('slider');
    for (const slider of await sliders.all()) {
      await expect(slider).toHaveAccessibleName(/\S/);
      await slider.focus(); await expect(slider).toBeFocused();
    }
    await page.locator('.skip-link').focus();
    await expect(page.locator('.skip-link')).toBeVisible();
    await page.locator('.skip-link').evaluate((element) => (element as HTMLElement).blur());
    if (viewport.width < 1000) {
      await page.getByText('Enlarge diagram', { exact: true }).click();
      await expect(page.locator('.diagram-scroll')).toBeVisible();
      const enlarged = await page.locator('#enlarged-scene svg').boundingBox();
      const scrollRegion = await page.locator('.diagram-scroll').boundingBox();
      expect(enlarged?.width).toBeGreaterThanOrEqual(640);
      expect(scrollRegion?.width).toBeLessThanOrEqual(viewport.width);
      await expect(page.locator('.diagram-scroll')).toHaveAccessibleName(/\S/);
      await page.locator('.diagram-scroll').focus();
      await expect(page.locator('.diagram-scroll')).toBeFocused();
      const before = await page.locator('#enlarged-scene').innerHTML();
      const control = page.getByRole('slider').first();
      const direction = Number(await control.inputValue()) < Number(await control.getAttribute('max')) ? 'ArrowRight' : 'ArrowLeft';
      await control.press(direction);
      await expect.poll(() => page.locator('#enlarged-scene').innerHTML()).not.toBe(before);
      expect(await page.locator('#enlarged-scene').innerHTML()).toBe(await page.locator('#scene-image').innerHTML());
      await page.getByRole('button', { name: 'Reset model', exact: true }).click();
      await page.getByText('Enlarge diagram', { exact: true }).click();
      expect(await documentHasHorizontalOverflow(page)).toBe(false);
    }
    const figure = page.locator('#scene-image');
    const box = await figure.boundingBox();
    expect(box?.width).toBeGreaterThan(250);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(viewport.width + 1);
    const initial = await page.locator('#scene-summary').innerText();
    await page.waitForTimeout(750);
    await expect(page.locator('#scene-summary')).toHaveText(initial);
    if (process.env.CAPTURE_SCREENSHOTS === '1') {
      await mkdir('test-results/screenshots', { recursive: true });
      await page.screenshot({ path: `test-results/screenshots/${lesson.scene.kind}-${viewport.name}.png`, fullPage: true, animations: 'disabled' });
    }
    if (viewport.name === 'desktop') {
      await page.emulateMedia({ media: 'print' });
      await expect(page.locator('.scene-controls')).toBeHidden();
      await expect(page.locator('#scene-image svg')).toBeVisible();
      await expect(page.locator('#definition')).toBeVisible();
      await expect(page.locator('.practice-item').first()).toBeVisible();
    }
  });
}
