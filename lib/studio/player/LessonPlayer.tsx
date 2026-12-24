import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Pause, Play, RotateCcw, ScrollText, SkipBack, StepBack, Volume2, VolumeX } from "lucide-react";
import {
  beatTiming, clipId, initialState, mainPath, reduce, sceneOf, stepOf, summarize,
  type Action, type Checkpoint, type Interaction, type Lesson, type PlayerState, type TracedEvent,
} from "../engine";
import { Board } from "./Board";

export type StampedEvent = TracedEvent & { at: string };
export interface LessonPlayerProps {
  lesson: Lesson;
  /** Stable learning events (scene entered, answer attempted, hint opened, completed...). */
  onTrace?: (event: StampedEvent) => void;
  /** Render inside another page instead of filling the window. */
  embedded?: boolean;
  /** Small link area in the top bar, e.g. back to the lesson list. */
  topSlot?: ReactNode;
  /** Whether captions start switched on. Default true. */
  initialCaptions?: boolean;
}

const SPEEDS = [0.75, 1, 1.25, 1.5] as const;

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return reduced;
}

/** The sentence of the narration that is being "spoken" right now. */
function captionAt(lesson: Lesson, st: PlayerState): string {
  const step = stepOf(lesson, st.sceneId, st.stepIndex);
  if (!step || step.type !== "beat") return "";
  if (step.captions?.length) {
    let cur = "";
    for (const c of [...step.captions].sort((a, b) => a.at - b.at)) if (c.at * 1000 <= st.elapsed) cur = c.text;
    return cur || (step.captions[0]?.text ?? "");
  }
  const text = step.narration ?? "";
  const parts = text.match(/[^.!?]+[.!?]+(\s+|$)|[^.!?]+$/g) ?? [text];
  if (parts.length <= 1) return text;
  const total = Math.max(1, text.length);
  const at = Math.min(0.999, st.elapsed / Math.max(1, st.duration)) * total;
  let seen = 0;
  for (const p of parts) {
    seen += p.length;
    if (at < seen) return p.trim();
  }
  return (parts[parts.length - 1] ?? "").trim();
}

function currentClip(lesson: Lesson, st: PlayerState): string | null {
  const step = stepOf(lesson, st.sceneId, st.stepIndex);
  if (!step) return null;
  if (st.status === "beat" && step.type === "beat") return step.narration ? clipId(st.sceneId, step.id, "narration") : null;
  if (st.status === "feedback") return st.feedback?.clipId ?? null;
  if (st.status === "checkpoint" && step.type === "checkpoint") return st.feedback?.clipId ?? clipId(st.sceneId, step.id, "prompt");
  return null;
}

function EntryField({ it, pos, dispatch }: { it: Extract<Interaction, { type: "entry" }>; pos: CSSProperties; dispatch: (a: Action) => void }) {
  const [text, setText] = useState("");
  return (
    <label className="mx-field" style={pos}>
      <span className="mx-field-label">{it.label}</span>
      <span className="mx-field-row">
        <input
          className="mx-input" data-testid={`entry-${it.id}`} value={text} autoComplete="off" enterKeyHint="done"
          inputMode={it.kind === "number" ? "decimal" : "text"} maxLength={12}
          onChange={(e) => {
            setText(e.target.value);
            dispatch({ type: "SET_VAR", interactionId: it.id, value: e.target.value });
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              dispatch({ type: "SUBMIT" });
            }
          }}
        />
        {it.unit && <span className="mx-unit" aria-hidden="true">{it.unit}</span>}
      </span>
      {it.unit && <span className="mx-sr">in {it.unit}</span>}
    </label>
  );
}

function CheckpointControls({ lesson, cp, st, dispatch }: { lesson: Lesson; cp: Checkpoint; st: PlayerState; dispatch: (a: Action) => void }) {
  const W = lesson.board.width;
  const H = lesson.board.height;
  const at = (x: number, y: number): CSSProperties => ({ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` });
  return (
    <>
      {cp.interactions.map((it) => {
        if (it.type === "entry") return <EntryField key={it.id} it={it} pos={at(it.x, it.y)} dispatch={dispatch} />;
        if (it.type === "slider") {
          const v = st.board.vars[it.variable];
          const value = typeof v === "number" ? v : it.min;
          return (
            <label key={it.id} className="mx-field" style={at(it.x, it.y)}>
              <span className="mx-field-label">{it.label}: {value}{it.unit ? ` ${it.unit}` : ""}</span>
              <input className="mx-range" type="range" min={it.min} max={it.max} step={it.step} value={value} data-testid={`slider-${it.id}`}
                onChange={(e) => dispatch({ type: "SET_VAR", interactionId: it.id, value: Number(e.target.value) })} />
            </label>
          );
        }
        return null;
      })}
      <button type="button" className="mx-check mx-check-board" style={at(cp.submit?.x ?? W / 2, cp.submit?.y ?? H - 44)} onClick={() => dispatch({ type: "SUBMIT" })}>
        {cp.submit?.label ?? "Check"}
      </button>
    </>
  );
}

export function LessonPlayer({ lesson, onTrace, embedded = false, topSlot, initialCaptions = true }: LessonPlayerProps) {
  const reducer = useCallback((s: PlayerState, a: Action) => reduce(lesson, s, a), [lesson]);
  const [st, dispatch] = useReducer(reducer, lesson, initialState);
  const [speed, setSpeed] = useState<number>(1);
  const [captions, setCaptions] = useState(initialCaptions);
  const [muted, setMuted] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const reducedMotion = useReducedMotion();
  const rootRef = useRef<HTMLDivElement | null>(null);

  const path = useMemo(() => mainPath(lesson), [lesson]);
  const scene = sceneOf(lesson, st.sceneId);
  const step = stepOf(lesson, st.sceneId, st.stepIndex);
  const cp = st.status === "checkpoint" && step?.type === "checkpoint" ? step : null;
  const sum = summarize(lesson, st);
  const timed = st.status === "beat" || st.status === "feedback";
  const hasAudio = Object.keys(lesson.assets?.audio ?? {}).length > 0;

  /* ---- clock: narration time only advances while playing, and never during a checkpoint ---- */
  useEffect(() => {
    if (!st.playing || !timed) return;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const loop = (now: number) => {
      acc += Math.min(250, now - last) * speed;
      last = now;
      if (acc >= 32) {
        dispatch({ type: "TICK", dt: acc });
        acc = 0;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [st.playing, timed, speed]);

  /* ---- trace events out ---- */
  const sent = useRef(0);
  const onTraceRef = useRef(onTrace);
  onTraceRef.current = onTrace;
  useEffect(() => {
    for (let i = sent.current; i < st.events.length; i++) {
      const ev = st.events[i];
      if (!ev) continue;
      const stamped: StampedEvent = { ...ev, at: new Date().toISOString() };
      onTraceRef.current?.(stamped);
      window.dispatchEvent(new CustomEvent("mathexplained:trace", { detail: stamped }));
    }
    sent.current = st.events.length;
  }, [st.events]);

  /* ---- optional supplied audio (never synthesised here) ---- */
  const clip = currentClip(lesson, st);
  const url = clip ? lesson.assets?.audio?.[clip]?.url : undefined;
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const live = useRef({ playing: st.playing, status: st.status, speed, muted });
  live.current = { playing: st.playing, status: st.status, speed, muted };
  const entrySeq = st.entrySeq;
  useEffect(() => {
    if (!url || !clip) return;
    // "current" goes false the moment this clip is replaced (repeat, back, restart, next step),
    // so a late metadata/ended callback from an old element can never touch the new step.
    let current = true;
    const audio = new Audio();
    audio.preload = "auto";
    audio.muted = live.current.muted;
    audio.src = url;
    audio.playbackRate = live.current.speed;
    audioRef.current = audio;
    const onMeta = () => {
      if (current && Number.isFinite(audio.duration)) dispatch({ type: "MEDIA_DURATION", entrySeq, clip, ms: audio.duration * 1000 });
    };
    audio.addEventListener("loadedmetadata", onMeta);
    if (live.current.status === "checkpoint" || live.current.playing) void audio.play().catch(() => undefined);
    return () => {
      current = false;
      audio.removeEventListener("loadedmetadata", onMeta);
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      if (audioRef.current === audio) audioRef.current = null;
    };
  }, [url, clip, entrySeq]);
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !timed) return;
    if (st.playing) void audio.play().catch(() => undefined);
    else audio.pause();
  }, [st.playing, timed]);
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
      audioRef.current.muted = muted;
    }
  }, [speed, muted]);

  /* ---- keyboard shortcuts (ignored while typing or on a board object) ---- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || !rootRef.current) return;
      if (t && t !== document.body && !rootRef.current.contains(t)) return;
      if (t && t.closest("input, textarea, select, button, a, [role=button], [contenteditable=true]")) return;
      const k = e.key.toLowerCase();
      if (k === " " || k === "k") {
        e.preventDefault();
        dispatch(st.status === "idle" ? { type: "START" } : st.playing ? { type: "PAUSE" } : { type: "PLAY" });
      } else if (k === "b") dispatch({ type: "BACK" });
      else if (k === "r") dispatch({ type: "REPEAT" });
      else if (k === "c") setCaptions((c) => !c);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [st.status, st.playing]);

  /* ---- caption strip ---- */
  const detour = st.returnStack.length > 0;
  let captionText = "";
  let tone: "plain" | "right" | "wrong" | "info" | "task" = "plain";
  let sub: { text: string; tone: string } | null = null;
  /** Tells the learner whether this step is guided, a prediction, or independent practice. */
  const stepKind = cp ? (cp.transfer ? "On your own" : cp.graded === false ? "Prediction" : "Guided step") : null;
  if (st.status === "beat") captionText = captions ? captionAt(lesson, st) : "";
  else if (st.status === "feedback" && st.feedback) {
    captionText = st.feedback.text;
    tone = st.feedback.tone;
  } else if (cp) {
    captionText = cp.prompt;
    tone = "task";
    if (st.feedback) sub = { text: st.feedback.text, tone: st.feedback.tone };
  } else if (st.status === "done") captionText = "Lesson complete.";

  /* ---- timeline ---- */
  const anchor = st.returnStack[0] ?? { sceneId: st.sceneId, stepIndex: st.stepIndex };
  const curIndex = st.status === "done" ? path.length : st.status === "idle" ? -1 : path.findIndex((p) => p.sceneId === anchor.sceneId && p.stepIndex === anchor.stepIndex);
  const fraction = st.status === "beat" && !detour ? Math.min(1, st.elapsed / Math.max(1, st.duration)) : 0;

  /* ---- transcript: a running log of everything said so far, detours and feedback included ---- */
  type Line = { text: string; kind: "say" | "task" | "feedback"; detour: boolean };
  const [transcript, setTranscript] = useState<Line[]>([]);
  const restarts = st.events.reduce((n, e) => n + (e.type === "lesson_restarted" ? 1 : 0), 0);
  useEffect(() => setTranscript([]), [restarts]);
  useEffect(() => {
    if (st.status === "idle" || st.status === "done" || !step) return;
    const text = step.type === "beat" ? (step.narration ?? "") : step.prompt;
    if (text) setTranscript((t) => [...t.slice(-199), { text, kind: step.type === "beat" ? "say" : "task", detour }]);
    // One line per entry into a step; entrySeq changes exactly then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [st.entrySeq]);
  const feedbackText = st.feedback && st.feedback.tone !== "info" ? st.feedback.text : null;
  useEffect(() => {
    if (feedbackText) setTranscript((t) => [...t.slice(-199), { text: feedbackText, kind: "feedback", detour: false }]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feedbackText, st.attempts]);

  const estimate = useMemo(() => {
    let ms = 0;
    for (const p of path) ms += p.step.type === "beat" ? beatTiming(lesson, p.sceneId, p.step).duration : 30000;
    return Math.max(1, Math.round(ms / 60000));
  }, [path, lesson]);
  const fmtScore = (n: number) => String(Math.round(n * 100) / 100);

  return (
    <div ref={rootRef} className="mx-player" data-embedded={embedded ? "1" : "0"} data-status={st.status} data-testid="mx-player">
      <div className="mx-top">
        {topSlot}
        <span className="mx-top-title">{lesson.title}</span>
        <span className="mx-top-scene">{st.status === "idle" ? lesson.meta.gradeBand : (scene?.title ?? "")}</span>
        {st.status !== "idle" && sum.maxScore > 0 && (
          <span className="mx-top-score" data-testid="mx-score" aria-label={`Score ${fmtScore(sum.score)} out of ${fmtScore(sum.maxScore)}`}>
            {fmtScore(sum.score)} / {fmtScore(sum.maxScore)} pts
          </span>
        )}
      </div>

      <Board lesson={lesson} board={st.board} checkpoint={cp} entrySeq={st.entrySeq} dispatch={dispatch} reducedMotion={reducedMotion}>
        {cp && <CheckpointControls lesson={lesson} cp={cp} st={st} dispatch={dispatch} />}
        {st.status === "idle" && (
          <div className="mx-cover">
            <span className="mx-band">{lesson.meta.gradeBand} · about {estimate} min</span>
            <h1>{lesson.title}</h1>
            {lesson.meta.summary && <p>{lesson.meta.summary}</p>}
            <button type="button" className="mx-check" onClick={() => dispatch({ type: "START" })}>Start lesson</button>
          </div>
        )}
        {st.status === "done" && (
          <div className="mx-done" data-testid="mx-done">
            <span>Lesson complete{sum.maxScore > 0 ? ` · ${fmtScore(sum.score)} of ${fmtScore(sum.maxScore)} points` : ""}</span>
            <button type="button" className="mx-check" onClick={() => dispatch({ type: "RESTART" })}>Start again</button>
          </div>
        )}
      </Board>

      <div className="mx-caption" role="status" aria-live="polite" data-tone={tone} data-testid="mx-caption">
        {detour && <span className="mx-badge">{scene?.kind === "prerequisite" ? "Review" : "Hint"}</span>}
        {cp && <span className="mx-badge" data-kind="turn" data-testid="mx-step-kind">{stepKind}</span>}
        {sub ? (
          <span className="mx-caption-stack">
            <span className="mx-caption-task">{captionText}</span>
            <span className="mx-caption-sub mx-caption" style={{ minHeight: 0, padding: 0 }} data-tone={sub.tone} data-testid="mx-feedback">{sub.text}</span>
          </span>
        ) : (
          <span className={tone === "task" ? "mx-caption-task" : undefined}>{captionText}</span>
        )}
      </div>

      {cp && (
        <button type="button" className="mx-check mx-check-strip" onClick={() => dispatch({ type: "SUBMIT" })}>
          {cp.submit?.label ?? "Check"}
        </button>
      )}

      <div className="mx-controls">
        <div className="mx-group">
          <button type="button" className="mx-btn mx-btn-primary" disabled={!timed && st.status !== "idle"}
            aria-label={st.status === "idle" ? "Start lesson" : cp ? "Paused for your answer" : st.playing ? "Pause" : "Play"}
            title={cp ? "Paused for your answer" : "Play / pause (Space)"}
            onClick={() => dispatch(st.status === "idle" ? { type: "START" } : st.playing ? { type: "PAUSE" } : { type: "PLAY" })}>
            {st.playing && timed ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
          </button>
          <button type="button" className="mx-btn" aria-label="Back one step" title="Back one step (B)" disabled={st.history.length < 2} onClick={() => dispatch({ type: "BACK" })}>
            <StepBack aria-hidden="true" />
          </button>
          <button type="button" className="mx-btn" aria-label="Repeat this step" title="Repeat this step (R)" disabled={st.history.length < 1 || st.status === "done"} onClick={() => dispatch({ type: "REPEAT" })}>
            <RotateCcw aria-hidden="true" />
          </button>
          <button type="button" className="mx-btn" aria-label="Restart lesson" title="Restart lesson" disabled={st.status === "idle"} onClick={() => dispatch({ type: "RESTART" })}>
            <SkipBack aria-hidden="true" />
          </button>
        </div>

        <div className="mx-timeline" role="group" aria-label={`Lesson progress: ${Math.round(sum.progress * 100)} percent`} data-testid="mx-timeline" data-progress={Math.round(sum.progress * 100)}>
          {path.map((p, i) => {
            const state = i < curIndex ? "done" : i === curIndex ? "now" : "todo";
            const isCp = p.step.type === "checkpoint";
            const canSeek = i < curIndex || (i === curIndex && detour);
            return (
              <button key={`${p.sceneId}/${p.step.id}`} type="button" className="mx-seg" data-state={state} data-cp={isCp ? "1" : "0"} disabled={!canSeek}
                aria-label={`${isCp ? "Checkpoint" : "Step"} ${i + 1} of ${path.length}${canSeek ? ": go back here" : state === "now" ? ": current" : ": not reached yet"}`}
                onClick={() => dispatch({ type: "SEEK", index: i })}>
                {state === "now" && !isCp && <i style={{ width: `${fraction * 100}%` }} />}
              </button>
            );
          })}
        </div>

        <div className="mx-group">
          <button type="button" className="mx-btn" aria-label={`Playback speed ${speed} times. Change speed`} title="Playback speed"
            onClick={() => setSpeed((s) => SPEEDS[(SPEEDS.indexOf(s as (typeof SPEEDS)[number]) + 1) % SPEEDS.length] ?? 1)}>
            {speed}×
          </button>
          <button type="button" className="mx-btn" aria-pressed={captions} aria-label="Captions" title="Captions (C)" onClick={() => setCaptions((c) => !c)}>CC</button>
          <button type="button" className="mx-btn" aria-pressed={showTranscript} aria-label="Transcript" title="Transcript of what has been said" onClick={() => setShowTranscript((v) => !v)}>
            <ScrollText aria-hidden="true" />
          </button>
          {hasAudio && (
            <button type="button" className="mx-btn" aria-pressed={muted} aria-label="Mute narration audio" title="Mute narration audio" onClick={() => setMuted((m) => !m)}>
              {muted ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
            </button>
          )}
        </div>
      </div>

      {showTranscript && (
        <ol className="mx-transcript" aria-label="Transcript" data-testid="mx-transcript">
          {transcript.length === 0 && <li>The narration text appears here as the lesson plays.</li>}
          {transcript.map((l, i) => (
            <li key={i} data-kind={l.kind} data-detour={l.detour ? "1" : "0"}>
              {l.detour && <span className="mx-sr">Hint: </span>}
              {l.text}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
