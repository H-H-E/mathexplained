"use client";
import type { Lesson } from "../engine";
import { LessonPlayer } from "./LessonPlayer";
import "./player.css";
export default function StudioPlayer({lesson}: {lesson: Lesson}) {
  return <LessonPlayer lesson={lesson} topSlot={<a href="/learn/" aria-label="All guided lessons">← Lessons</a>} />;
}
