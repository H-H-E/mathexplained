/**
 * MathExplained lesson format, version 1.
 * This file is the single source of truth: TypeScript types are inferred from it and
 * the published JSON Schema (schema/lesson.v1.schema.json) is generated from it.
 */
import { z } from "zod";
import { OP_NAMES, type Expr } from "./expr";

// Never let the validator generate code at runtime: lessons must load under a strict
// Content-Security-Policy (no 'unsafe-eval'), e.g. inside an LMS.
z.config({ jitless: true });

export const SCHEMA_VERSION = 1 as const;

const Id = z
  .string()
  .regex(/^[A-Za-z][A-Za-z0-9_-]{0,63}$/, "Use letters, digits, - or _ and start with a letter (max 64).");
const Coord = z.number().min(-4000).max(8000);
const Size = z.number().min(0).max(4000);
const Seconds = z.number().min(0).max(120);
const ShortText = z.string().max(160);
const Narration = z.string().min(1).max(700);

export const ExprSchema: z.ZodType<Expr> = z.lazy(() =>
  z.union([
    z.number(),
    z.string().max(200),
    z.boolean(),
    z.strictObject({ var: Id }),
    z.strictObject({ op: z.enum(OP_NAMES), args: z.array(ExprSchema).max(8) }),
  ]),
);

export const ColorSchema = z.enum(["ink", "orange", "teal", "muted", "red", "paper"]);
export type Color = z.infer<typeof ColorSchema>;

export const BIND_PROPS = [
  "x", "y", "x2", "y2", "width", "height", "r", "size", "start", "end",
  "cols", "rows", "cell", "length", "opacity", "text", "label", "num", "den", "hidden",
] as const;

const base = {
  id: Id,
  x: Coord,
  y: Coord,
  color: ColorSchema.optional(),
  fill: ColorSchema.optional(),
  fillOpacity: z.number().min(0).max(1).optional(),
  strokeWidth: z.number().min(0).max(16).optional(),
  opacity: z.number().min(0).max(1).optional(),
  dash: z.boolean().optional(),
  hidden: z.boolean().optional(),
  /** Parent group id: this object's position is relative to the group. */
  group: Id.optional(),
  /** Spoken/assistive name used when the object is interactive. */
  a11y: ShortText.optional(),
  /** Live bindings: property name -> expression over board variables. */
  bind: z.partialRecord(z.enum(BIND_PROPS), ExprSchema).optional(),
};

const TextObject = z.strictObject({
  ...base,
  type: z.literal("text"),
  text: ShortText,
  size: z.number().min(10).max(160).optional(),
  anchor: z.enum(["start", "middle", "end"]).optional(),
  style: z.enum(["plain", "math"]).optional(),
  weight: z.enum(["regular", "bold"]).optional(),
  /** Keep this text positioned beside another object. */
  attach: z
    .strictObject({
      to: Id,
      side: z.enum(["top", "bottom", "left", "right", "center"]),
      gap: z.number().min(-200).max(200).optional(),
    })
    .optional(),
});
const FractionObject = z.strictObject({
  ...base,
  type: z.literal("fraction"),
  num: z.string().max(12),
  den: z.string().max(12),
  size: z.number().min(10).max(160).optional(),
});
const LineObject = z.strictObject({
  ...base,
  type: z.literal("line"),
  x2: Coord,
  y2: Coord,
  arrow: z.enum(["none", "end", "both"]).optional(),
});
const PolygonObject = z.strictObject({
  ...base,
  type: z.literal("polygon"),
  /** Points relative to (x, y). */
  points: z.array(z.tuple([Coord, Coord])).min(3).max(40),
});
const RectObject = z.strictObject({
  ...base,
  type: z.literal("rect"),
  width: Size,
  height: Size,
  rx: z.number().min(0).max(200).optional(),
});
const CircleObject = z.strictObject({ ...base, type: z.literal("circle"), r: Size });
const SectorObject = z.strictObject({
  ...base,
  type: z.literal("sector"),
  r: Size,
  /** Degrees, 0 = pointing right, increasing clockwise. */
  start: z.number().min(-720).max(720),
  end: z.number().min(-720).max(720),
});
const AxesObject = z.strictObject({
  ...base,
  type: z.literal("axes"),
  width: Size,
  height: Size,
  xMin: z.number(),
  xMax: z.number(),
  yMin: z.number(),
  yMax: z.number(),
  xStep: z.number().positive(),
  yStep: z.number().positive(),
  xLabel: ShortText.optional(),
  yLabel: ShortText.optional(),
});
const NumberLineObject = z.strictObject({
  ...base,
  type: z.literal("numberLine"),
  length: Size,
  min: z.number(),
  max: z.number(),
  step: z.number().positive(),
  labelEvery: z.number().int().min(1).max(100).optional(),
});
const GridObject = z.strictObject({
  ...base,
  type: z.literal("grid"),
  cols: z.number().min(0).max(60),
  rows: z.number().min(0).max(60),
  cell: z.number().min(4).max(400),
});
const CounterObject = z.strictObject({
  ...base,
  type: z.literal("counter"),
  size: z.number().min(8).max(300),
  shape: z.enum(["disc", "box"]).optional(),
  label: z.string().max(12).optional(),
});
const GroupObject = z.strictObject({ ...base, type: z.literal("group") });

export const BoardObjectSchema = z.discriminatedUnion("type", [
  TextObject, FractionObject, LineObject, PolygonObject, RectObject, CircleObject,
  SectorObject, AxesObject, NumberLineObject, GridObject, CounterObject, GroupObject,
]);
export type BoardObject = z.infer<typeof BoardObjectSchema>;

const Targets = z.union([Id, z.array(Id).min(1).max(80)]);
const Anim = z.enum(["draw", "fade", "none"]);
export const TRANSFORM_PROPS = [
  "x", "y", "x2", "y2", "width", "height", "r", "size", "start", "end",
  "cols", "rows", "cell", "length", "opacity",
] as const;

export const CommandSchema = z.discriminatedUnion("cmd", [
  z.strictObject({ cmd: z.literal("add"), object: BoardObjectSchema, animate: Anim.optional(), duration: Seconds.optional() }),
  z.strictObject({ cmd: z.literal("remove"), target: Targets }),
  z.strictObject({ cmd: z.literal("draw"), target: Targets, duration: Seconds.optional() }),
  z.strictObject({ cmd: z.literal("reveal"), target: Targets, duration: Seconds.optional() }),
  z.strictObject({ cmd: z.literal("hide"), target: Targets }),
  z.strictObject({
    cmd: z.literal("move"),
    target: Targets,
    to: z.strictObject({ x: Coord, y: Coord }).optional(),
    by: z.strictObject({ dx: Coord, dy: Coord }).optional(),
    duration: Seconds.optional(),
  }),
  z.strictObject({
    cmd: z.literal("transform"),
    target: Targets,
    props: z.partialRecord(z.enum(TRANSFORM_PROPS), z.number()).optional(),
    points: z.array(z.tuple([Coord, Coord])).min(3).max(40).optional(),
    duration: Seconds.optional(),
  }),
  z.strictObject({
    cmd: z.literal("style"),
    target: Targets,
    color: ColorSchema.optional(),
    fill: ColorSchema.optional(),
    fillOpacity: z.number().min(0).max(1).optional(),
    dash: z.boolean().optional(),
  }),
  z.strictObject({ cmd: z.literal("highlight"), target: Targets, color: ColorSchema.optional(), off: z.boolean().optional() }),
  z.strictObject({
    cmd: z.literal("label"),
    id: Id,
    target: Id,
    text: ShortText,
    side: z.enum(["top", "bottom", "left", "right", "center"]),
    gap: z.number().min(-200).max(200).optional(),
    color: ColorSchema.optional(),
    size: z.number().min(10).max(160).optional(),
  }),
  z.strictObject({ cmd: z.literal("write"), target: Id, text: ShortText, duration: Seconds.optional() }),
  z.strictObject({ cmd: z.literal("set"), variable: Id, value: ExprSchema, duration: Seconds.optional() }),
  z.strictObject({ cmd: z.literal("clear") }),
]);
export type Command = z.infer<typeof CommandSchema>;

const Commands = z.array(CommandSchema).max(120);

const CueSchema = z
  .strictObject({
    /** Seconds from the start of the beat. */
    at: Seconds.optional(),
    /** Or: fire when the narration reaches this phrase. */
    atText: z.string().min(1).max(120).optional(),
    do: Commands.min(1),
  })
  .refine((c) => (c.at === undefined) !== (c.atText === undefined), {
    message: 'Give exactly one of "at" (seconds) or "atText" (a phrase from the narration).',
  });
export type Cue = z.infer<typeof CueSchema>;

const BeatSchema = z.strictObject({
  type: z.literal("beat"),
  id: Id,
  narration: Narration.optional(),
  /** Optional explicit caption timing; otherwise captions follow sentences. */
  captions: z.array(z.strictObject({ at: Seconds, text: Narration })).max(20).optional(),
  /** Seconds. Defaults to the supplied audio length, else an estimate from the text. */
  duration: Seconds.optional(),
  cues: z.array(CueSchema).max(40).optional(),
});

const Bounds = z.strictObject({
  minX: Coord.optional(), maxX: Coord.optional(), minY: Coord.optional(), maxY: Coord.optional(),
});
export const InteractionSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("entry"), id: Id, variable: Id, kind: z.enum(["number", "text"]),
    x: Coord, y: Coord, label: ShortText, unit: z.string().max(16).optional(),
  }),
  z.strictObject({
    type: z.literal("select"), id: Id, variable: Id, targets: z.array(Id).min(1).max(80),
    max: z.number().int().min(1).max(80).optional(),
  }),
  z.strictObject({ type: z.literal("tap"), id: Id, variable: Id, targets: z.array(Id).min(1).max(80), action: z.literal("remove") }),
  z.strictObject({
    type: z.literal("drag"), id: Id, targets: z.array(Id).min(1).max(80),
    axis: z.enum(["x", "y", "both"]).optional(),
    snap: z.number().min(1).max(500).optional(),
    bounds: Bounds.optional(),
    /** Writes a board variable from the dragged position: (pos - origin) / unit. */
    sets: z.strictObject({ variable: Id, axis: z.enum(["x", "y"]), origin: Coord, unit: z.number().positive() }).optional(),
    /** Drop zones: each counts how many targets sit inside a rect on the board. */
    zones: z.array(z.strictObject({ id: Id, target: Id, variable: Id })).max(12).optional(),
  }),
  z.strictObject({
    type: z.literal("slider"), id: Id, variable: Id, min: z.number(), max: z.number(), step: z.number().positive(),
    x: Coord, y: Coord, label: ShortText, unit: z.string().max(16).optional(),
  }),
]);
export type Interaction = z.infer<typeof InteractionSchema>;

const CheckpointSchema = z.strictObject({
  type: z.literal("checkpoint"),
  id: Id,
  prompt: Narration,
  /** Graded checkpoints count toward the score. Default true. */
  graded: z.boolean().optional(),
  /** Marks an independent transfer problem: hints must not give its answer away. */
  transfer: z.boolean().optional(),
  points: z.number().min(0).max(100).optional(),
  /** Points when passed after a wrong attempt. Defaults to half of "points". */
  retryPoints: z.number().min(0).max(100).optional(),
  enter: Commands.optional(),
  interactions: z.array(InteractionSchema).min(1).max(12),
  submit: z.strictObject({ x: Coord, y: Coord, label: z.string().min(1).max(24).optional() }).optional(),
  pass: ExprSchema,
  onPass: z.strictObject({ feedback: Narration, do: Commands.optional() }),
  wrong: z
    .array(
      z.strictObject({
        id: Id,
        when: ExprSchema,
        misconception: ShortText.optional(),
        feedback: Narration,
        goto: Id.optional(),
      }),
    )
    .max(12),
  /** Required default wrong pathway. */
  fallback: z.strictObject({ feedback: Narration, goto: Id.optional() }),
});
export type Checkpoint = z.infer<typeof CheckpointSchema>;
export type Beat = z.infer<typeof BeatSchema>;

const StepSchema = z.discriminatedUnion("type", [BeatSchema, CheckpointSchema]);
export type Step = z.infer<typeof StepSchema>;

const SceneSchema = z.strictObject({
  id: Id,
  title: ShortText,
  /** main = on the lesson path. hint / prerequisite = detours opened by a wrong answer. */
  kind: z.enum(["main", "hint", "prerequisite"]),
  enter: z
    .strictObject({ board: z.enum(["keep", "clear"]).optional(), transition: z.enum(["cut", "fade"]).optional() })
    .optional(),
  objects: z.array(BoardObjectSchema).max(200).optional(),
  steps: z.array(StepSchema).min(1).max(60),
  next: Id.optional(),
  /** Detours only: restore the checkpoint drawing (default) or keep what the detour drew. */
  onReturn: z.enum(["restore", "keep"]).optional(),
});
export type Scene = z.infer<typeof SceneSchema>;

const AudioUrl = z
  .string()
  .max(2000)
  .regex(
    /^(https?:\/\/[^\s"'<>]+|data:audio\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+|blob:[^\s"'<>]+|(?!\/\/)[A-Za-z0-9_.\/-]+)$/,
    "Audio must be an http(s) URL, a relative file path or a data:audio URL.",
  );

export const LessonSchema = z.strictObject({
  schemaVersion: z.literal(SCHEMA_VERSION),
  id: Id,
  title: z.string().min(1).max(120),
  meta: z.strictObject({
    skillId: z.string().min(1).max(120),
    gradeBand: z.string().min(1).max(40),
    prerequisites: z.array(z.string().min(1).max(120)).max(20),
    objectives: z.array(z.string().min(1).max(240)).min(1).max(10),
    summary: z.string().max(300).optional(),
    language: z.string().max(12).optional(),
  }),
  board: z.strictObject({ width: z.number().min(200).max(2000), height: z.number().min(200).max(2000) }),
  variables: z.record(Id, z.union([z.number(), z.string().max(200), z.boolean()])).optional(),
  /** Derived values, evaluated in order. Later entries may use earlier ones. */
  derived: z.array(z.strictObject({ name: Id, value: ExprSchema })).max(40).optional(),
  assets: z
    .strictObject({
      /** Keyed by narration clip id (see the narration manifest). */
      audio: z.record(z.string().regex(/^[A-Za-z0-9_.\-/]{1,200}$/), z.strictObject({ url: AudioUrl, durationSec: Seconds.optional() })).optional(),
    })
    .optional(),
  startingScene: Id,
  scenes: z.array(SceneSchema).min(1).max(80),
});
export type Lesson = z.infer<typeof LessonSchema>;

export function lessonJsonSchema(): Record<string, unknown> {
  const schema = z.toJSONSchema(LessonSchema, { target: "draft-2020-12", reused: "ref" }) as Record<string, unknown>;
  return {
    $id: "https://mathexplained.studio/schema/lesson.v1.schema.json",
    title: "MathExplained lesson (version 1)",
    ...schema,
  };
}
