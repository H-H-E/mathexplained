/**
 * Import validation. Nothing reaches the renderer unless this returns ok.
 * Stage 1: shape (zod, strict - unknown keys are errors).
 * Stage 2: references, graph, expressions, and a dry run of every command on every branch.
 */
import { applyCommands, bbox, emptyBoard, resolveBoard, type BoardState } from "./board";
import { checkExpr, comparedConstants, type ExprProblem } from "./expr";
import { narrationClips } from "./manifest";
import { beatTiming } from "./runtime";
import { LessonSchema, type Checkpoint, type Command, type Lesson, type Scene } from "./schema";

export interface Issue {
  severity: "error" | "warning";
  /** Where in the JSON, e.g. scenes[2].steps[1].pass.args[0] */
  path: string;
  message: string;
}
export type ValidationResult =
  | { ok: true; lesson: Lesson; issues: Issue[] }
  | { ok: false; lesson: null; issues: Issue[] };

const fmtPath = (path: ReadonlyArray<PropertyKey>): string =>
  path.reduce<string>((acc, k) => (typeof k === "number" ? `${acc}[${k}]` : acc ? `${acc}.${String(k)}` : String(k)), "") || "(root)";

export function parseLessonJson(text: string): ValidationResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, lesson: null, issues: [{ severity: "error", path: "(file)", message: `This is not valid JSON: ${msg}` }] };
  }
  return validateLesson(data);
}

export function validateLesson(data: unknown): ValidationResult {
  if (typeof data === "object" && data !== null && "schemaVersion" in data && (data as { schemaVersion: unknown }).schemaVersion !== 1) {
    return {
      ok: false, lesson: null,
      issues: [{ severity: "error", path: "schemaVersion", message: `This player reads schemaVersion 1. The file says ${JSON.stringify((data as { schemaVersion: unknown }).schemaVersion)}.` }],
    };
  }
  const parsed = LessonSchema.safeParse(data);
  if (!parsed.success) {
    const issues: Issue[] = [];
    const walk = (list: ReadonlyArray<{ path: PropertyKey[]; message: string; code?: string; errors?: unknown; keys?: unknown }>, prefix: PropertyKey[]) => {
      for (const i of list) {
        const path = [...prefix, ...i.path];
        const nested = (i as { errors?: { path: PropertyKey[]; message: string }[][] }).errors;
        if (i.code === "invalid_union" && Array.isArray(nested) && nested.length) {
          // Report the branch that got furthest: it is usually the one the author meant.
          const best = [...nested].sort((a, b) => a.length - b.length)[0];
          if (best && best.length) {
            walk(best, path);
            continue;
          }
        }
        let message = i.message;
        if (i.code === "unrecognized_keys") message = `Unknown field(s): ${((i as { keys?: string[] }).keys ?? []).join(", ")}. Check the spelling against the schema.`;
        issues.push({ severity: "error", path: fmtPath(path), message });
      }
    };
    walk(parsed.error.issues, []);
    return { ok: false, lesson: null, issues: issues.slice(0, 60) };
  }
  const issues = checkLesson(parsed.data);
  if (issues.some((i) => i.severity === "error")) return { ok: false, lesson: null, issues };
  return { ok: true, lesson: parsed.data, issues };
}

function checkLesson(lesson: Lesson): Issue[] {
  const issues: Issue[] = [];
  const err = (path: string, message: string) => issues.push({ severity: "error", path, message });
  const warn = (path: string, message: string) => issues.push({ severity: "warning", path, message });
  const scenes = new Map<string, { scene: Scene; index: number }>();

  lesson.scenes.forEach((scene, index) => {
    if (scenes.has(scene.id)) err(`scenes[${index}].id`, `Scene id "${scene.id}" is used more than once.`);
    else scenes.set(scene.id, { scene, index });
    const stepIds = new Set<string>();
    scene.steps.forEach((step, si) => {
      if (stepIds.has(step.id)) err(`scenes[${index}].steps[${si}].id`, `Step id "${step.id}" is used twice in scene "${scene.id}".`);
      stepIds.add(step.id);
    });
  });

  /* ----- variables and expressions ----- */
  const known = new Set<string>(Object.keys(lesson.variables ?? {}));
  const exprProblems: ExprProblem[] = [];
  (lesson.derived ?? []).forEach((d, i) => {
    if (known.has(d.name)) err(`derived[${i}].name`, `"${d.name}" is already a variable. Derived names must be new.`);
    checkExpr(d.value, known, `derived[${i}].value`, exprProblems);
    known.add(d.name);
  });
  const derivedNames = new Set((lesson.derived ?? []).map((d) => d.name));
  // Interaction and "set" variables exist for the whole lesson once declared anywhere.
  const eachCommand = (fn: (c: Command, path: string) => void) => {
    lesson.scenes.forEach((scene, si) => {
      scene.steps.forEach((step, ti) => {
        const p = `scenes[${si}].steps[${ti}]`;
        if (step.type === "beat") step.cues?.forEach((cue, ci) => cue.do.forEach((c, k) => fn(c, `${p}.cues[${ci}].do[${k}]`)));
        else {
          step.enter?.forEach((c, k) => fn(c, `${p}.enter[${k}]`));
          step.onPass.do?.forEach((c, k) => fn(c, `${p}.onPass.do[${k}]`));
        }
      });
    });
  };
  const writable = (name: string, path: string) => {
    if (derivedNames.has(name)) err(path, `"${name}" is a derived value and cannot be written. Write one of the variables it is computed from.`);
    known.add(name);
  };
  eachCommand((c, path) => {
    if (c.cmd === "set") writable(c.variable, `${path}.variable`);
  });
  lesson.scenes.forEach((scene, si) =>
    scene.steps.forEach((step, ti) => {
      if (step.type !== "checkpoint") return;
      step.interactions.forEach((it, ii) => {
        const p = `scenes[${si}].steps[${ti}].interactions[${ii}]`;
        if ("variable" in it) writable(it.variable, `${p}.variable`);
        if (it.type === "drag") {
          if (it.sets) writable(it.sets.variable, `${p}.sets.variable`);
          it.zones?.forEach((z, zi) => writable(z.variable, `${p}.zones[${zi}].variable`));
        }
        if (it.type === "slider" && it.max <= it.min) err(`${p}.max`, "Slider max must be greater than min.");
      });
    }),
  );
  const checkObjectBinds = (o: { bind?: Record<string, unknown> | undefined }, path: string) => {
    for (const [prop, expr] of Object.entries(o.bind ?? {})) checkExpr(expr as never, known, `${path}.bind.${prop}`, exprProblems);
  };
  lesson.scenes.forEach((scene, si) => {
    scene.objects?.forEach((o, oi) => checkObjectBinds(o, `scenes[${si}].objects[${oi}]`));
    scene.steps.forEach((step, ti) => {
      if (step.type !== "checkpoint") return;
      const p = `scenes[${si}].steps[${ti}]`;
      checkExpr(step.pass, known, `${p}.pass`, exprProblems);
      const ruleIds = new Set<string>();
      step.wrong.forEach((w, wi) => {
        checkExpr(w.when, known, `${p}.wrong[${wi}].when`, exprProblems);
        if (ruleIds.has(w.id)) err(`${p}.wrong[${wi}].id`, `Wrong-answer rule id "${w.id}" is used twice in this checkpoint.`);
        ruleIds.add(w.id);
      });
      const ids = new Set<string>();
      step.interactions.forEach((it, ii) => {
        if (ids.has(it.id)) err(`${p}.interactions[${ii}].id`, `Interaction id "${it.id}" is used twice in this checkpoint.`);
        ids.add(it.id);
      });
    });
  });
  eachCommand((c, path) => {
    if (c.cmd === "set") checkExpr(c.value, known, `${path}.value`, exprProblems);
    if (c.cmd === "add") checkObjectBinds(c.object, `${path}.object`);
  });
  for (const p of exprProblems) err(p.path, p.message);

  /* ----- graph ----- */
  if (!scenes.has(lesson.startingScene)) err("startingScene", `Starting scene "${lesson.startingScene}" does not exist.`);
  else if (scenes.get(lesson.startingScene)?.scene.kind !== "main") err("startingScene", "The starting scene must be a main scene.");

  const reachable = new Set<string>();
  const gotos = (cp: Checkpoint) => [...cp.wrong.map((w, wi) => ({ goto: w.goto, at: `wrong[${wi}].goto` })), { goto: cp.fallback.goto, at: "fallback.goto" }];
  lesson.scenes.forEach((scene, si) => {
    const p = `scenes[${si}]`;
    const detour = scene.kind !== "main";
    if (scene.next !== undefined) {
      const target = scenes.get(scene.next);
      if (!target) err(`${p}.next`, `Scene "${scene.next}" does not exist.`);
      else if (!detour && target.scene.kind !== "main") err(`${p}.next`, `A main scene can only continue to another main scene. "${scene.next}" is a ${target.scene.kind} scene: open it from a wrong-answer rule instead.`);
      else if (detour && target.scene.kind === "main") err(`${p}.next`, `A ${scene.kind} scene returns to its checkpoint by itself. Remove "next", or point it at another detour scene.`);
    }
    if (!detour && scene.onReturn !== undefined) warn(`${p}.onReturn`, '"onReturn" only applies to hint and prerequisite scenes.');
    scene.steps.forEach((step, ti) => {
      if (step.type !== "checkpoint") return;
      const sp = `${p}.steps[${ti}]`;
      if (detour) err(sp, "Checkpoints inside hint or prerequisite scenes are not supported in version 1. Keep detours as explanation only.");
      for (const g of gotos(step)) {
        if (g.goto === undefined) continue;
        const target = scenes.get(g.goto);
        if (!target) err(`${sp}.${g.at}`, `Scene "${g.goto}" does not exist.`);
        else if (target.scene.kind === "main") err(`${sp}.${g.at}`, `A wrong answer can only open a hint or prerequisite scene. "${g.goto}" is a main scene.`);
      }
      if (step.retryPoints !== undefined && step.retryPoints > (step.points ?? 1)) warn(`${sp}.retryPoints`, "retryPoints is larger than points.");
    });
  });

  // Cycles: the only loop allowed is checkpoint -> detour -> back to the same checkpoint.
  const walkNext = (start: string, label: string) => {
    const seen: string[] = [];
    let id: string | undefined = start;
    while (id) {
      if (seen.includes(id)) {
        const idx = scenes.get(id)?.index ?? 0;
        err(`scenes[${idx}].next`, `${label} loops back on itself: ${[...seen.slice(seen.indexOf(id)), id].join(" → ")}. Only retry loops through a checkpoint are allowed.`);
        return seen;
      }
      seen.push(id);
      id = scenes.get(id)?.scene.next;
    }
    return seen;
  };
  const main = scenes.has(lesson.startingScene) ? walkNext(lesson.startingScene, "The main path") : [];
  main.forEach((id) => reachable.add(id));
  for (const id of main) {
    const entry = scenes.get(id);
    if (!entry) continue;
    for (const step of entry.scene.steps) {
      if (step.type !== "checkpoint") continue;
      for (const g of gotos(step)) if (g.goto && scenes.has(g.goto)) walkNext(g.goto, "This detour").forEach((d) => reachable.add(d));
    }
  }
  lesson.scenes.forEach((scene, si) => {
    if (!reachable.has(scene.id)) err(`scenes[${si}]`, `Scene "${scene.id}" can never be reached. Link it with "next" or a wrong-answer "goto", or delete it.`);
  });

  /* ----- timing and narration ----- */
  lesson.scenes.forEach((scene, si) =>
    scene.steps.forEach((step, ti) => {
      if (step.type !== "beat") return;
      const p = `scenes[${si}].steps[${ti}]`;
      if (!step.narration && !step.cues?.length) warn(p, "This beat has no narration and no cues, so nothing happens in it.");
      step.cues?.forEach((cue, ci) => {
        if (cue.atText !== undefined && !(step.narration ?? "").includes(cue.atText))
          err(`${p}.cues[${ci}].atText`, `The phrase "${cue.atText}" is not in this beat's narration, so the cue has no moment to fire.`);
      });
      const timing = beatTiming(lesson, scene.id, step);
      if (step.duration !== undefined && timing.duration > step.duration * 1000 + 1) warn(`${p}.duration`, `A cue fires later than the beat's duration; the beat is stretched to ${(timing.duration / 1000).toFixed(1)} s.`);
      step.captions?.forEach((c, ci) => {
        if (c.at * 1000 > timing.duration) warn(`${p}.captions[${ci}].at`, "This caption starts after the beat has ended.");
      });
    }),
  );
  const clipIds = new Set(narrationClips(lesson).map((c) => c.clipId));
  for (const [key, a] of Object.entries(lesson.assets?.audio ?? {})) {
    if (!clipIds.has(key)) err(`assets.audio.${key}`, `No narration clip has the id "${key}". Use ids from the narration manifest.`);
    else if (a.durationSec === undefined) warn(`assets.audio.${key}.durationSec`, "Without durationSec the timeline uses the text estimate, so cues may drift from the audio.");
  }

  /* ----- dry run: apply every command on every branch ----- */
  if (!issues.some((i) => i.severity === "error")) dryRun(lesson, scenes, err, warn);

  /* ----- transfer problems must stay independent ----- */
  lesson.scenes.forEach((scene, si) =>
    scene.steps.forEach((step, ti) => {
      if (step.type !== "checkpoint" || !step.transfer) return;
      const p = `scenes[${si}].steps[${ti}]`;
      const answers = [...new Set(comparedConstants(step.pass))];
      const leaks = (text: string) => answers.filter((a) => new RegExp(`(^|[^0-9.])${String(a).replace(".", "\\.")}([^0-9.]|\\.?$|\\.\\s)`).test(text));
      const say = (where: string, text: string) => {
        const found = leaks(text);
        if (found.length) warn(where, `This is a transfer problem, but the text contains its answer (${found.join(", ")}). Nudge without giving the result.`);
      };
      step.wrong.forEach((w, wi) => say(`${p}.wrong[${wi}].feedback`, w.feedback));
      say(`${p}.fallback.feedback`, step.fallback.feedback);
      for (const g of [...step.wrong.map((w) => w.goto), step.fallback.goto]) {
        const hint = g ? scenes.get(g) : undefined;
        if (!hint) continue;
        hint.scene.steps.forEach((hs, hi) => {
          if (hs.type === "beat" && hs.narration) say(`scenes[${hint.index}].steps[${hi}].narration`, hs.narration);
        });
      }
    }),
  );

  return issues;
}

function dryRun(
  lesson: Lesson,
  scenes: Map<string, { scene: Scene; index: number }>,
  err: (path: string, message: string) => void,
  warn: (path: string, message: string) => void,
) {
  const W = lesson.board.width;
  const H = lesson.board.height;
  const seenMsg = new Set<string>();
  const once = (fn: typeof err, path: string, message: string) => {
    const k = `${path}|${message}`;
    if (!seenMsg.has(k)) {
      seenMsg.add(k);
      fn(path, message);
    }
  };
  const run = (board: BoardState, cmds: readonly Command[] | undefined, path: string): BoardState => {
    let b = board;
    (cmds ?? []).forEach((c, k) => {
      b = applyCommands(b, [c], lesson.derived, (m) => once(err, `${path}[${k}]`, m));
    });
    return b;
  };
  const checkBounds = (board: BoardState, path: string) => {
    for (const o of resolveBoard(board, lesson.derived)) {
      if (o.hidden || o.type === "group") continue;
      const b = bbox(o);
      if (b.x + b.w < 0 || b.y + b.h < 0 || b.x > W || b.y > H) once(warn, path, `"${o.id}" is completely outside the ${W}×${H} board here, so the learner cannot see it.`);
      else if (b.x < -4 || b.y < -4 || b.x + b.w > W + 4 || b.y + b.h > H + 4) once(warn, path, `"${o.id}" sticks out past the edge of the ${W}×${H} board here.`);
    }
    for (const o of Object.values(board.objects)) {
      if (o.group !== undefined && board.objects[o.group]?.type !== "group") once(err, path, `"${o.id}" names group "${o.group}", which is not a group object on the board.`);
      if (o.type === "text" && o.attach && !board.objects[o.attach.to]) once(err, path, `Text "${o.id}" is attached to "${o.attach.to}", which is not on the board.`);
    }
  };
  const enter = (board: BoardState, scene: Scene, index: number): BoardState => {
    const cmds: Command[] = [];
    if (scene.enter?.board === "clear") cmds.push({ cmd: "clear" });
    let b = applyCommands(board, cmds, lesson.derived);
    (scene.objects ?? []).forEach((object, oi) => {
      b = applyCommands(b, [{ cmd: "add", object, animate: "none" }], lesson.derived, (m) => once(err, `scenes[${index}].objects[${oi}]`, m));
    });
    return b;
  };
  const playScene = (board: BoardState, id: string, depth: number): BoardState => {
    const entry = scenes.get(id);
    if (!entry || depth > 80) return board;
    const { scene, index } = entry;
    let b = enter(board, scene, index);
    scene.steps.forEach((step, ti) => {
      const p = `scenes[${index}].steps[${ti}]`;
      if (step.type === "beat") {
        const original = step.cues ?? [];
        for (const cue of beatTiming(lesson, scene.id, step).cues) {
          const ci = original.findIndex((c) => c.do === cue.do);
          b = run(b, cue.do, `${p}.cues[${ci}].do`);
        }
        checkBounds(b, p);
        return;
      }
      b = run(b, step.enter, `${p}.enter`);
      checkBounds(b, p);
      step.interactions.forEach((it, ii) => {
        const ip = `${p}.interactions[${ii}]`;
        if (it.type === "entry" || it.type === "slider") {
          if (it.x < 0 || it.x > W || it.y < 0 || it.y > H) once(err, ip, `This ${it.type} is placed outside the ${W}×${H} board.`);
          return;
        }
        it.targets.forEach((t, k) => {
          const o = b.objects[t];
          if (!o) once(err, `${ip}.targets[${k}]`, `Target "${t}" is not on the board when this checkpoint opens.`);
          else if (it.type === "drag" && o.group) once(err, `${ip}.targets[${k}]`, `"${t}" is inside a group. Draggable objects must not be grouped.`);
          else if (o.hidden) once(warn, `${ip}.targets[${k}]`, `Target "${t}" is hidden when this checkpoint opens.`);
        });
        if (it.type === "drag") {
          it.zones?.forEach((z, zi) => {
            const zo = b.objects[z.target];
            if (!zo) once(err, `${ip}.zones[${zi}].target`, `Drop zone "${z.target}" is not on the board when this checkpoint opens.`);
            else if (zo.type !== "rect") once(err, `${ip}.zones[${zi}].target`, `Drop zone "${z.target}" must be a rect.`);
          });
          if (it.sets && it.targets.length !== 1) once(err, `${ip}.sets`, '"sets" needs exactly one drag target.');
        }
      });
      // Each detour is played on top of the checkpoint drawing; the main path then continues from the checkpoint.
      const visited = new Set<string>();
      for (const g of [...step.wrong.map((w) => w.goto), step.fallback.goto]) {
        if (!g || visited.has(g)) continue;
        visited.add(g);
        let hb = b;
        let hid: string | undefined = g;
        for (let n = 0; hid && n < 20; n++) {
          hb = playScene(hb, hid, depth + 1);
          hid = scenes.get(hid)?.scene.next;
        }
      }
      b = run(b, step.onPass.do, `${p}.onPass.do`);
      checkBounds(b, `${p}.onPass`);
    });
    return b;
  };
  let board = emptyBoard(lesson);
  let id: string | undefined = lesson.startingScene;
  for (let n = 0; id && n < 200; n++) {
    board = playScene(board, id, 0);
    id = scenes.get(id)?.scene.next;
  }
}
