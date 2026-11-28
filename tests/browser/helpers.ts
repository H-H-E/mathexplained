import fs from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { LessonSchema, type Lesson } from '../../lib/content/schema';
import { sceneKinds } from '../../lib/scenes/specs';

export const lessons: Lesson[] = fs.readdirSync(path.join(process.cwd(), 'content/lessons')).filter((f) => f.endsWith('.json')).sort().map((file) => LessonSchema.parse(JSON.parse(fs.readFileSync(path.join(process.cwd(), 'content/lessons', file), 'utf8'))));
export const representatives = sceneKinds.map((kind) => lessons.find((lesson) => lesson.scene.kind === kind)).filter((lesson): lesson is Lesson => !!lesson);
export async function waitForLessonRuntime(page: Page) {
  await page.locator('.reveal-steps').first().waitFor({ state: 'visible' });
}
export async function documentHasHorizontalOverflow(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
}
export function lessonTestKey(id: string, category: 'functional' | 'nojs') { return `lesson:${id}:${category}`; }
