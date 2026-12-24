import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { test } from "node:test";
import { validateLesson } from "../../lib/studio/engine";
import manifest from "../../content/studio-manifest.json";
import curriculum from "../../content/manifest.json";
test("guided release includes every canonical curriculum ID once and preserves exact candidate bytes", () => {
  const rows = manifest.items.filter(x => x.grades.length > 0);
  assert.equal(rows.length, manifest.candidateCount);
  assert.equal(rows.length, 281);
  assert.equal(new Set(rows.map(r => r.id)).size, 281);
  assert.equal(manifest.sourceCommit, curriculum.source.commit);
  assert.deepEqual(rows.map(r => r.id).sort(), curriculum.concepts.map(c => c.id).sort());
  for (const row of manifest.items) {
    const raw = readFileSync(new URL("../../content/studio-lessons/" + row.id + ".json", import.meta.url));
    assert.equal(createHash("sha256").update(raw).digest("hex"), row.sha256, row.id);
    const result = validateLesson(JSON.parse(raw.toString("utf8")));
    assert.ok(result.ok, row.id);
    if (row.grades.length) {
      assert.equal(result.lesson.meta.skillId, row.id);
      assert.equal(Object.keys(result.lesson.assets?.audio ?? {}).length, 0, row.id);
    }
  }
});
