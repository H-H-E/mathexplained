/**
 * The player state machine. Pure: (lesson, state, action) -> state.
 * No timers, no DOM, no lesson-specific branches. The React player only feeds it
 * clock ticks and learner input, so the whole journey is testable headlessly.
 */
import { applyCommands, bbox, computeEnv, emptyBoard, resolveBoard, type BoardState, type RObj } from "./board";
import { evaluate, parseNumberEntry, truthy, type Value } from "./expr";
import type { Beat, Checkpoint, Command, Interaction, Lesson, Scene, Step } from "./schema";

export type TraceEvent =
  | { type: "lesson_started"; lessonId: string }
  | { type: "scene_entered"; lessonId: string; sceneId: string; kind: Scene["kind"] }
  | { type: "checkpoint_shown"; lessonId: string; sceneId: string; checkpointId: string }
  | {
      type: "answer_attempted";
      lessonId: string;
      sceneId: string;
      checkpointId: string;
      attempt: number;
      correct: boolean;
      /** Which wrong rule matched: a rule id, or "fallback". */
      ruleId: string | null;
      misconception: string | null;
      response: Record<string, Value>;
    }
  | { type: "hint_opened"; lessonId: string; sceneId: string; checkpointId: string; hintSceneId: string }
  | { type: "hint_closed"; lessonId: string; sceneId: string; checkpointId: string; hintSceneId: string }
  | { type: "checkpoint_passed"; lessonId: string; sceneId: string; checkpointId: string; attempts: number; points: number; maxPoints: number }
  | { type: "lesson_completed"; lessonId: string; score: number; maxScore: number }
  | { type: "lesson_restarted"; lessonId: string };
export type TracedEvent = TraceEvent & { seq: number };

interface ReturnEntry {
  sceneId: string;
  stepIndex: number;
  board: BoardState;
}
interface Frame {
  sceneId: string;
  stepIndex: number;
  board: BoardState;
  returnStack: readonly ReturnEntry[];
}
export interface Feedback {
  tone: "right" | "wrong" | "info";
  text: string;
  clipId: string | null;
}
type After = { kind: "advance" } | { kind: "hint"; sceneId: string };

export interface PlayerState {
  status: "idle" | "beat" | "checkpoint" | "feedback" | "done";
  playing: boolean;
  sceneId: string;
  stepIndex: number;
  elapsed: number;
  duration: number;
  cuesFired: number;
  /** Increments every time a step is (re)entered; useful as a React key. */
  entrySeq: number;
  board: BoardState;
  returnStack: readonly ReturnEntry[];
  history: readonly Frame[];
  feedback: Feedback | null;
  after: After | null;
  attempts: Readonly<Record<string, number>>;
  earned: Readonly<Record<string, number>>;
  /** Furthest position reached on the main path (index into mainPath). */
  furthest: number;
  events: readonly TracedEvent[];
}

export type Action =
  | { type: "START" }
  | { type: "PLAY" }
  | { type: "PAUSE" }
  | { type: "TICK"; dt: number }
  | { type: "REPEAT" }
  | { type: "BACK" }
  | { type: "RESTART" }
  | { type: "SEEK"; index: number }
  | { type: "SET_VAR"; interactionId: string; value: Value }
  | { type: "TOGGLE"; interactionId: string; objectId: string }
  | { type: "DRAG"; interactionId: string; objectId: string; x: number; y: number }
  | { type: "ZONE_CYCLE"; interactionId: string; objectId: string }
  | { type: "SUBMIT" }
  /** Supplied audio reported its real length. Only ever lengthens the current clip, and is ignored if the player has moved on. */
  | { type: "MEDIA_DURATION"; entrySeq: number; clip: string; ms: number };

/* ---------- lookups ---------- */

export const sceneOf = (lesson: Lesson, id: string): Scene | undefined => lesson.scenes.find((s) => s.id === id);
export const stepOf = (lesson: Lesson, sceneId: string, i: number): Step | undefined => sceneOf(lesson, sceneId)?.steps[i];

export interface PathItem {
  sceneId: string;
  stepIndex: number;
  step: Step;
}
/** The main path: scenes followed through "next" from the starting scene. */
export function mainPath(lesson: Lesson): PathItem[] {
  const out: PathItem[] = [];
  const seen = new Set<string>();
  let id: string | undefined = lesson.startingScene;
  while (id && !seen.has(id)) {
    seen.add(id);
    const scene = sceneOf(lesson, id);
    if (!scene) break;
    scene.steps.forEach((step, stepIndex) => out.push({ sceneId: scene.id, stepIndex, step }));
    id = scene.next;
  }
  return out;
}

export type ClipRole = "narration" | "prompt" | "pass" | "wrong" | "fallback";
export const clipId = (sceneId: string, stepId: string, role: ClipRole, ruleId?: string): string =>
  role === "narration" ? `${sceneId}/${stepId}`
  : role === "wrong" ? `${sceneId}/${stepId}/wrong.${ruleId ?? ""}`
  : `${sceneId}/${stepId}/${role}`;

/** Reading time for text shown without audio, in ms (about 155 words a minute). */
export function estimateMs(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1800, Math.round((words / 2.6 + 0.7) * 1000));
}
const clipMs = (lesson: Lesson, id: string, text: string): number => {
  const d = lesson.assets?.audio?.[id]?.durationSec;
  return d !== undefined && d > 0 ? Math.round(d * 1000) : estimateMs(text);
};

export interface TimedCue {
  t: number;
  do: readonly Command[];
}
export function beatTiming(lesson: Lesson, sceneId: string, beat: Beat): { duration: number; cues: TimedCue[] } {
  const text = beat.narration ?? "";
  const base = beat.duration !== undefined ? Math.round(beat.duration * 1000) : text ? clipMs(lesson, clipId(sceneId, beat.id, "narration"), text) : 0;
  const cues = (beat.cues ?? []).map((c, i) => {
    let t = 0;
    if (c.at !== undefined) t = Math.round(c.at * 1000);
    else if (c.atText !== undefined && text) {
      const at = text.indexOf(c.atText);
      t = at < 0 ? 0 : Math.round((at / Math.max(1, text.length)) * base);
    }
    return { t, do: c.do, i };
  });
  cues.sort((a, b) => a.t - b.t || a.i - b.i);
  const lastCue = cues.reduce((m, c) => Math.max(m, c.t), 0);
  return { duration: Math.max(base, lastCue + 900, 900), cues };
}

export interface ScoreSummary {
  score: number;
  maxScore: number;
  completed: boolean;
  /** 0..1 share of the main path reached. Independent of score. */
  progress: number;
}
const isGraded = (c: Checkpoint) => c.graded !== false;
export function summarize(lesson: Lesson, st: PlayerState): ScoreSummary {
  const path = mainPath(lesson);
  let maxScore = 0;
  for (const p of path) if (p.step.type === "checkpoint" && isGraded(p.step)) maxScore += p.step.points ?? 1;
  const score = Object.values(st.earned).reduce((a, b) => a + b, 0);
  const completed = st.status === "done";
  return { score, maxScore, completed, progress: completed ? 1 : path.length ? st.furthest / path.length : 0 };
}

/* ---------- state construction ---------- */

export function initialState(lesson: Lesson): PlayerState {
  return {
    status: "idle", playing: false, sceneId: lesson.startingScene, stepIndex: 0, elapsed: 0, duration: 0, cuesFired: 0,
    entrySeq: 0, board: emptyBoard(lesson), returnStack: [], history: [], feedback: null, after: null,
    attempts: {}, earned: {}, furthest: 0, events: [],
  };
}

const emit = (st: PlayerState, ev: TraceEvent): PlayerState => ({ ...st, events: [...st.events, { ...ev, seq: st.events.length }] });

function fireCues(lesson: Lesson, st: PlayerState): PlayerState {
  const step = stepOf(lesson, st.sceneId, st.stepIndex);
  if (!step || step.type !== "beat") return st;
  const { cues } = beatTiming(lesson, st.sceneId, step);
  let board = st.board;
  let fired = st.cuesFired;
  while (fired < cues.length) {
    const cue = cues[fired];
    if (!cue || cue.t > st.elapsed) break;
    board = applyCommands(board, cue.do, lesson.derived);
    fired++;
  }
  return fired === st.cuesFired ? st : { ...st, board, cuesFired: fired };
}

/** Recompute interaction variables from what is on the board. */
function syncInteractionVars(lesson: Lesson, board: BoardState, cp: Checkpoint, fresh: boolean): BoardState {
  const vars: Record<string, Value> = { ...board.vars };
  let resolved: RObj[] | null = null;
  const res = () => (resolved ??= resolveBoard({ ...board, vars }, lesson.derived));
  for (const it of cp.interactions) {
    if (it.type === "entry") {
      if (fresh) vars[it.variable] = "";
    } else if (it.type === "slider") {
      const cur = vars[it.variable];
      if (typeof cur !== "number" || cur < it.min || cur > it.max) vars[it.variable] = it.min;
    } else if (it.type === "select") {
      vars[it.variable] = it.targets.filter((id) => board.objects[id]?.selected === true);
    } else if (it.type === "tap") {
      vars[it.variable] = it.targets.filter((id) => board.objects[id]?.removed === true).length;
    } else {
      if (it.sets && vars[it.sets.variable] === undefined) {
        const o = board.objects[it.targets[0] ?? ""];
        if (o) vars[it.sets.variable] = ((it.sets.axis === "x" ? o.x : o.y) - it.sets.origin) / it.sets.unit;
      }
      for (const z of it.zones ?? []) {
        const zone = res().find((o) => o.id === z.target);
        if (!zone) continue;
        const zb = bbox(zone);
        vars[z.variable] = it.targets.filter((id) => {
          const o = res().find((r) => r.id === id);
          if (!o || o.removed) return false;
          const b = bbox(o);
          const cx = b.x + b.w / 2;
          const cy = b.y + b.h / 2;
          return cx >= zb.x && cx <= zb.x + zb.w && cy >= zb.y && cy <= zb.y + zb.h;
        }).length;
      }
    }
  }
  return { ...board, vars };
}

function enterStep(lesson: Lesson, st: PlayerState, sceneId: string, stepIndex: number, opts: { skipEnter?: boolean } = {}): PlayerState {
  const step = stepOf(lesson, sceneId, stepIndex);
  if (!step) return st;
  const path = mainPath(lesson);
  const at = path.findIndex((p) => p.sceneId === sceneId && p.stepIndex === stepIndex);
  let next: PlayerState = {
    ...st,
    sceneId, stepIndex, elapsed: 0, cuesFired: 0, entrySeq: st.entrySeq + 1, feedback: null, after: null,
    furthest: Math.max(st.furthest, at),
    history: [...st.history, { sceneId, stepIndex, board: st.board, returnStack: st.returnStack }],
  };
  if (step.type === "beat") {
    next = { ...next, status: "beat", duration: beatTiming(lesson, sceneId, step).duration };
    return fireCues(lesson, next);
  }
  let board = next.board;
  if (!opts.skipEnter && step.enter) board = applyCommands(board, step.enter, lesson.derived);
  board = syncInteractionVars(lesson, board, step, true);
  next = { ...next, status: "checkpoint", duration: 0, board };
  return emit(next, { type: "checkpoint_shown", lessonId: lesson.id, sceneId, checkpointId: step.id });
}

function enterScene(lesson: Lesson, st: PlayerState, sceneId: string): PlayerState {
  const scene = sceneOf(lesson, sceneId);
  if (!scene) return st;
  const cmds: Command[] = [];
  if (scene.enter?.board === "clear") cmds.push({ cmd: "clear" });
  for (const object of scene.objects ?? []) cmds.push({ cmd: "add", object, animate: scene.enter?.transition === "fade" ? "fade" : "none" });
  const board = applyCommands(st.board, cmds, lesson.derived);
  const next = emit({ ...st, board }, { type: "scene_entered", lessonId: lesson.id, sceneId, kind: scene.kind });
  return enterStep(lesson, next, sceneId, 0);
}

function advance(lesson: Lesson, st: PlayerState): PlayerState {
  const scene = sceneOf(lesson, st.sceneId);
  if (!scene) return st;
  if (st.stepIndex + 1 < scene.steps.length) return enterStep(lesson, st, st.sceneId, st.stepIndex + 1);
  if (scene.next) return enterScene(lesson, st, scene.next);
  const ret = st.returnStack[st.returnStack.length - 1];
  if (ret) {
    const keep = scene.onReturn === "keep";
    const cp = stepOf(lesson, ret.sceneId, ret.stepIndex);
    let next: PlayerState = {
      ...st,
      returnStack: st.returnStack.slice(0, -1),
      board: keep ? st.board : { ...ret.board, motion: { seq: st.board.motion.seq + 1, ms: 0 }, clearSeq: st.board.clearSeq },
      history: st.history,
    };
    // The checkpoint is re-entered: drop the detour (and the old checkpoint frame) from the back history.
    for (let i = st.history.length - 1; i >= 0; i--) {
      const f = st.history[i];
      if (f && f.sceneId === ret.sceneId && f.stepIndex === ret.stepIndex && f.returnStack.length === next.returnStack.length) {
        next = { ...next, history: st.history.slice(0, i) };
        break;
      }
    }
    next = emit(next, { type: "hint_closed", lessonId: lesson.id, sceneId: ret.sceneId, checkpointId: cp?.id ?? "", hintSceneId: scene.id });
    return enterStep(lesson, next, ret.sceneId, ret.stepIndex, { skipEnter: keep });
  }
  const done: PlayerState = { ...st, status: "done", playing: false, feedback: null, after: null, furthest: mainPath(lesson).length };
  const sum = summarize(lesson, done);
  return emit(done, { type: "lesson_completed", lessonId: lesson.id, score: sum.score, maxScore: sum.maxScore });
}

function restoreFrame(lesson: Lesson, st: PlayerState, index: number): PlayerState {
  const frame = st.history[index];
  if (!frame) return st;
  const rewound: PlayerState = {
    ...st,
    history: st.history.slice(0, index),
    returnStack: frame.returnStack,
    board: { ...frame.board, motion: { seq: st.board.motion.seq + 1, ms: 0 }, clearSeq: st.board.clearSeq + 1 },
    playing: true,
  };
  return enterStep(lesson, rewound, frame.sceneId, frame.stepIndex);
}

/* ---------- learner input ---------- */

function currentCheckpoint(lesson: Lesson, st: PlayerState): Checkpoint | null {
  if (st.status !== "checkpoint") return null;
  const step = stepOf(lesson, st.sceneId, st.stepIndex);
  return step && step.type === "checkpoint" ? step : null;
}
const findInteraction = <T extends Interaction["type"]>(cp: Checkpoint, id: string, type: T) =>
  cp.interactions.find((i): i is Extract<Interaction, { type: T }> => i.id === id && i.type === type);

const snapTo = (v: number, snap: number | undefined, origin = 0) => (snap ? origin + Math.round((v - origin) / snap) * snap : v);
const clamp = (v: number, lo: number | undefined, hi: number | undefined) => Math.min(hi ?? Infinity, Math.max(lo ?? -Infinity, v));

function withObject(board: BoardState, id: string, fn: (o: RObj) => RObj): BoardState {
  const o = board.objects[id];
  return o ? { ...board, objects: { ...board.objects, [id]: fn(o) } } : board;
}

function submit(lesson: Lesson, st: PlayerState, cp: Checkpoint): PlayerState {
  const env = computeEnv(st.board.vars, lesson.derived);
  const response: Record<string, Value> = {};
  for (const it of cp.interactions) {
    if ("variable" in it) response[it.variable] = env[it.variable] ?? "";
    if (it.type === "drag") {
      if (it.sets) response[it.sets.variable] = env[it.sets.variable] ?? "";
      for (const z of it.zones ?? []) response[z.variable] = env[z.variable] ?? 0;
    }
  }
  const empty = cp.interactions.some((it) => it.type === "entry" && String(env[it.variable] ?? "").trim() === "");
  if (empty) return { ...st, feedback: { tone: "info", text: "Fill in every box on the board first.", clipId: null } };

  const attempt = (st.attempts[cp.id] ?? 0) + 1;
  const base = { lessonId: lesson.id, sceneId: st.sceneId, checkpointId: cp.id };
  let next: PlayerState = { ...st, attempts: { ...st.attempts, [cp.id]: attempt } };

  if (truthy(cp.pass, env)) {
    const maxPoints = cp.graded === false ? 0 : (cp.points ?? 1);
    const points = cp.graded === false ? 0 : attempt === 1 ? maxPoints : (cp.retryPoints ?? maxPoints / 2);
    const first = next.earned[cp.id] === undefined;
    next = emit(next, { type: "answer_attempted", ...base, attempt, correct: true, ruleId: null, misconception: null, response });
    if (first) {
      next = { ...next, earned: { ...next.earned, [cp.id]: points } };
      next = emit(next, { type: "checkpoint_passed", ...base, attempts: attempt, points, maxPoints });
    }
    const text = cp.onPass.feedback;
    const id = clipId(st.sceneId, cp.id, "pass");
    return {
      ...next,
      status: "feedback", playing: true, elapsed: 0, duration: clipMs(lesson, id, text),
      board: applyCommands(next.board, cp.onPass.do ?? [], lesson.derived),
      feedback: { tone: "right", text, clipId: id }, after: { kind: "advance" },
    };
  }

  const rule = cp.wrong.find((w) => truthy(w.when, env));
  const route = rule ?? cp.fallback;
  const id = rule ? clipId(st.sceneId, cp.id, "wrong", rule.id) : clipId(st.sceneId, cp.id, "fallback");
  next = emit(next, {
    type: "answer_attempted", ...base, attempt, correct: false,
    ruleId: rule ? rule.id : "fallback", misconception: rule?.misconception ?? null, response,
  });
  const feedback: Feedback = { tone: "wrong", text: route.feedback, clipId: id };
  if (route.goto && sceneOf(lesson, route.goto))
    return { ...next, status: "feedback", playing: true, elapsed: 0, duration: clipMs(lesson, id, route.feedback), feedback, after: { kind: "hint", sceneId: route.goto } };
  return { ...next, feedback };
}

/* ---------- reducer ---------- */

export function reduce(lesson: Lesson, st: PlayerState, action: Action): PlayerState {
  switch (action.type) {
    case "START": {
      if (st.status !== "idle") return st;
      const started = emit({ ...st, playing: true }, { type: "lesson_started", lessonId: lesson.id });
      return enterScene(lesson, started, lesson.startingScene);
    }
    case "RESTART": {
      const fresh = initialState(lesson);
      const base = emit({ ...fresh, events: st.events, playing: true }, { type: "lesson_restarted", lessonId: lesson.id });
      return enterScene(lesson, { ...base, board: { ...base.board, clearSeq: st.board.clearSeq + 1, motion: { seq: st.board.motion.seq + 1, ms: 0 } } }, lesson.startingScene);
    }
    case "PLAY":
      return st.status === "beat" || st.status === "feedback" ? { ...st, playing: true } : st;
    case "PAUSE":
      return st.status === "beat" || st.status === "feedback" ? { ...st, playing: false } : st;
    case "TICK": {
      if (!st.playing || (st.status !== "beat" && st.status !== "feedback") || !(action.dt > 0)) return st;
      const ticked = { ...st, elapsed: st.elapsed + action.dt };
      if (st.status === "beat") {
        const fired = fireCues(lesson, ticked);
        return fired.elapsed >= fired.duration ? advance(lesson, fired) : fired;
      }
      if (ticked.elapsed < ticked.duration) return ticked;
      if (st.after?.kind === "hint") {
        const cp = stepOf(lesson, st.sceneId, st.stepIndex);
        const frame = st.history[st.history.length - 1];
        const opened = emit(
          { ...ticked, returnStack: [...st.returnStack, { sceneId: st.sceneId, stepIndex: st.stepIndex, board: frame?.board ?? st.board }] },
          { type: "hint_opened", lessonId: lesson.id, sceneId: st.sceneId, checkpointId: cp?.id ?? "", hintSceneId: st.after.sceneId },
        );
        return enterScene(lesson, opened, st.after.sceneId);
      }
      return advance(lesson, ticked);
    }
    case "REPEAT":
      return st.history.length ? restoreFrame(lesson, st, st.history.length - 1) : st;
    case "BACK":
      return st.history.length ? restoreFrame(lesson, st, Math.max(0, st.history.length - 2)) : st;
    case "SEEK": {
      // Only backwards, to a place already visited: a graded checkpoint can never be skipped.
      const path = mainPath(lesson)[action.index];
      if (!path) return st;
      for (let i = st.history.length - 1; i >= 0; i--) {
        const f = st.history[i];
        if (f && f.sceneId === path.sceneId && f.stepIndex === path.stepIndex && f.returnStack.length === 0) return restoreFrame(lesson, st, i);
      }
      return st;
    }
    case "MEDIA_DURATION": {
      if (action.entrySeq !== st.entrySeq || !(action.ms > 0) || !Number.isFinite(action.ms)) return st;
      if (st.status === "feedback") return st.feedback?.clipId === action.clip && action.ms > st.duration ? { ...st, duration: Math.round(action.ms) } : st;
      if (st.status !== "beat") return st;
      const step = stepOf(lesson, st.sceneId, st.stepIndex);
      if (!step || clipId(st.sceneId, step.id, "narration") !== action.clip) return st;
      return action.ms > st.duration ? { ...st, duration: Math.round(action.ms) } : st;
    }
    case "SUBMIT": {
      const cp = currentCheckpoint(lesson, st);
      return cp ? submit(lesson, st, cp) : st;
    }
    case "SET_VAR": {
      const cp = currentCheckpoint(lesson, st);
      if (!cp) return st;
      const it = cp.interactions.find((i) => i.id === action.interactionId);
      if (!it || (it.type !== "entry" && it.type !== "slider")) return st;
      let value = action.value;
      if (it.type === "slider") value = clamp(snapTo(Number(value), it.step, it.min), it.min, it.max);
      else if (it.kind === "number") {
        value = parseNumberEntry(value);
      } else value = String(value).slice(0, 80);
      return { ...st, feedback: null, board: { ...st.board, vars: { ...st.board.vars, [it.variable]: value } } };
    }
    case "TOGGLE": {
      const cp = currentCheckpoint(lesson, st);
      if (!cp) return st;
      const it = cp.interactions.find((i) => i.id === action.interactionId);
      if (!it || (it.type !== "select" && it.type !== "tap") || !it.targets.includes(action.objectId)) return st;
      const o = st.board.objects[action.objectId];
      if (!o) return st;
      let board: BoardState;
      if (it.type === "select") {
        const count = it.targets.filter((id) => st.board.objects[id]?.selected === true).length;
        if (!o.selected && it.max !== undefined && count >= it.max) return st;
        board = withObject(st.board, o.id, (x) => ({ ...x, selected: !x.selected }));
      } else board = withObject(st.board, o.id, (x) => ({ ...x, removed: !x.removed }));
      return { ...st, feedback: null, board: syncInteractionVars(lesson, board, cp, false) };
    }
    case "DRAG": {
      const cp = currentCheckpoint(lesson, st);
      const it = cp ? findInteraction(cp, action.interactionId, "drag") : undefined;
      if (!cp || !it || !it.targets.includes(action.objectId)) return st;
      const o = st.board.objects[action.objectId];
      if (!o || o.group || !Number.isFinite(action.x) || !Number.isFinite(action.y)) return st;
      const axis = it.axis ?? "both";
      const max = { x: lesson.board.width, y: lesson.board.height };
      const x = axis === "y" ? o.x : clamp(clamp(snapTo(action.x, it.snap, it.sets?.axis === "x" ? it.sets.origin : 0), it.bounds?.minX, it.bounds?.maxX), 0, max.x);
      const y = axis === "x" ? o.y : clamp(clamp(snapTo(action.y, it.snap, it.sets?.axis === "y" ? it.sets.origin : 0), it.bounds?.minY, it.bounds?.maxY), 0, max.y);
      if (x === o.x && y === o.y) return st;
      let board = withObject(st.board, o.id, (obj) => {
        const moved = { ...obj, x, y };
        return moved.type === "line" ? { ...moved, x2: moved.x2 + (x - obj.x), y2: moved.y2 + (y - obj.y) } : moved;
      });
      if (it.sets) board = { ...board, vars: { ...board.vars, [it.sets.variable]: ((it.sets.axis === "x" ? x : y) - it.sets.origin) / it.sets.unit } };
      return { ...st, feedback: null, board: syncInteractionVars(lesson, board, cp, false) };
    }
    case "ZONE_CYCLE": {
      // Keyboard / switch alternative to dragging: send the object to the next drop zone.
      const cp = currentCheckpoint(lesson, st);
      const it = cp ? findInteraction(cp, action.interactionId, "drag") : undefined;
      if (!cp || !it || !it.zones?.length || !it.targets.includes(action.objectId)) return st;
      const resolved = resolveBoard(st.board, lesson.derived);
      const me = resolved.find((o) => o.id === action.objectId);
      if (!me) return st;
      const mb = bbox(me);
      const inside = (zb: { x: number; y: number; w: number; h: number }, b: typeof mb) =>
        b.x + b.w / 2 >= zb.x && b.x + b.w / 2 <= zb.x + zb.w && b.y + b.h / 2 >= zb.y && b.y + b.h / 2 <= zb.y + zb.h;
      const boxes = it.zones.map((z) => {
        const zo = resolved.find((o) => o.id === z.target);
        return zo ? bbox(zo) : null;
      });
      const current = boxes.findIndex((zb) => zb !== null && inside(zb, mb));
      const zb = boxes[(current + 1) % boxes.length];
      if (!zb) return st;
      const others = it.targets.filter((id) => id !== action.objectId).flatMap((id) => {
        const o = resolved.find((r) => r.id === id);
        return o && inside(zb, bbox(o)) ? [bbox(o)] : [];
      });
      const pitch = Math.max(mb.w, mb.h) + 8;
      const cols = Math.max(1, Math.floor((zb.w - 8) / pitch));
      let slot = { x: zb.x + pitch / 2 + 4, y: zb.y + pitch / 2 + 4 };
      for (let i = 0; i < 80; i++) {
        const cand = { x: zb.x + 4 + pitch / 2 + (i % cols) * pitch, y: zb.y + 4 + pitch / 2 + Math.floor(i / cols) * pitch };
        if (!others.some((b) => Math.abs(b.x + b.w / 2 - cand.x) < pitch * 0.6 && Math.abs(b.y + b.h / 2 - cand.y) < pitch * 0.6)) {
          slot = cand;
          break;
        }
      }
      const board = withObject(st.board, action.objectId, (o) => ({ ...o, x: o.x + slot.x - (mb.x + mb.w / 2), y: o.y + slot.y - (mb.y + mb.h / 2) }));
      return { ...st, feedback: null, board: syncInteractionVars(lesson, board, cp, false) };
    }
  }
}

/** Convenience for tests and tools: run the clock until the player needs the learner (or finishes). */
export function runUntilBlocked(lesson: Lesson, st: PlayerState, maxTicks = 20000): PlayerState {
  let s = st;
  for (let i = 0; i < maxTicks && s.playing && (s.status === "beat" || s.status === "feedback"); i++) s = reduce(lesson, s, { type: "TICK", dt: 250 });
  return s;
}

