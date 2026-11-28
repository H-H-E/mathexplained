import test from 'node:test';
import assert from 'node:assert/strict';
import { getLessons } from '../../lib/content/catalog';
import { hashValue } from '../../lib/curriculum/ingest';
import { buildPublishedLesson } from '../../lib/publishing/lesson';
import { renderLessonHtml } from '../../lib/rendering/lesson-html';

test('published HTML identifies the approved revision including its publication stamp', () => {
  const draft = structuredClone(getLessons()[0]);
  draft.validation = { status: 'pending' };
  const published = buildPublishedLesson(draft, '2026-11-28T00:00:00.000Z', 4);
  const expectedTag = `<meta name="math-lesson-content-hash" content="${hashValue(published)}">`;
  assert.equal(renderLessonHtml(published).includes(expectedTag), true);
  assert.equal(renderLessonHtml(draft).includes(expectedTag), false);
  const differentRevision = { ...published, intuition: published.intuition + ' A revised explanation.' };
  assert.equal(renderLessonHtml(differentRevision).includes(expectedTag), false);
  assert.equal(draft.validation.status, 'pending');
});
