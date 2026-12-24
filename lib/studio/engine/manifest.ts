/** Narration manifest: every clip a voice would need to read, with stable ids, for later batch TTS. */
import { clipId, estimateMs, type ClipRole } from "./runtime";
import type { Lesson, Scene } from "./schema";

export interface NarrationClip {
  clipId: string;
  sceneId: string;
  sceneKind: Scene["kind"];
  stepId: string;
  role: ClipRole;
  text: string;
  estimatedSeconds: number;
  /** FNV-1a hash of the text, so identical lines can share one recording. */
  textHash: string;
  hasAudio: boolean;
}
export interface NarrationManifest {
  manifestVersion: 1;
  lessonId: string;
  lessonTitle: string;
  language: string;
  clipCount: number;
  uniqueTextCount: number;
  estimatedTotalSeconds: number;
  clips: NarrationClip[];
}

function fnv(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

export function narrationClips(lesson: Lesson): NarrationClip[] {
  const clips: NarrationClip[] = [];
  const push = (scene: Scene, stepId: string, role: ClipRole, text: string, ruleId?: string) => {
    const id = clipId(scene.id, stepId, role, ruleId);
    clips.push({
      clipId: id, sceneId: scene.id, sceneKind: scene.kind, stepId, role, text,
      estimatedSeconds: Math.round(estimateMs(text) / 100) / 10, textHash: fnv(text),
      hasAudio: lesson.assets?.audio?.[id] !== undefined,
    });
  };
  for (const scene of lesson.scenes) {
    for (const step of scene.steps) {
      if (step.type === "beat") {
        if (step.narration) push(scene, step.id, "narration", step.narration);
        continue;
      }
      push(scene, step.id, "prompt", step.prompt);
      push(scene, step.id, "pass", step.onPass.feedback);
      for (const w of step.wrong) push(scene, step.id, "wrong", w.feedback, w.id);
      push(scene, step.id, "fallback", step.fallback.feedback);
    }
  }
  return clips;
}

export function narrationManifest(lesson: Lesson): NarrationManifest {
  const clips = narrationClips(lesson);
  return {
    manifestVersion: 1,
    lessonId: lesson.id,
    lessonTitle: lesson.title,
    language: lesson.meta.language ?? "en",
    clipCount: clips.length,
    uniqueTextCount: new Set(clips.map((c) => c.textHash)).size,
    estimatedTotalSeconds: Math.round(clips.reduce((a, c) => a + c.estimatedSeconds, 0)),
    clips,
  };
}
