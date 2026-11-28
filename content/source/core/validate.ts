import { EDGE_TYPES, NODE_TYPES, PACK_SCHEMA_VERSION, type Edge, type SubjectPack } from "./types";

export interface Issue { level: "error" | "warning"; code: string; message: string; ref?: string | undefined }
export interface ValidationResult {
  ok: boolean;
  issues: Issue[];
  /** Edges excluded from the runtime graph but kept for audit (never silently dropped). */
  quarantinedEdges: { edge: unknown; reason: string }[];
  /** Pack with only operational edges (nodes are never removed; duplicate nodes are an error). */
  pack: SubjectPack;
}

export const REVIEW_STATUSES = ["awaiting-review", "reviewed", "legacy-imported", "flagged", "rejected"] as const;
export const SOURCE_TYPES = ["official", "inferred", "expert-authored"] as const;
export const STATEMENT_KINDS = ["BIG_IDEA", "CURRICULAR_COMPETENCY", "CONTENT"] as const;
export const PRECISIONS = ["exact", "partial", "supporting"] as const;
/** Grade associations: 0 = Kindergarten … 12. */
export const GRADE_RANGE = { min: 0, max: 12 };

const own = (o: object, k: unknown) => typeof k === "string" && Object.prototype.hasOwnProperty.call(o, k);
const oneOf = (list: readonly string[], v: unknown) => typeof v === "string" && list.includes(v);
const inUnit = (x: unknown) => typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 1;
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const nonEmpty = (x: unknown) => typeof x === "string" && x.trim().length > 0;
const validGrade = (g: unknown) => typeof g === "number" && Number.isInteger(g) && g >= GRADE_RANGE.min && g <= GRADE_RANGE.max;

/** Find a cycle among gating edges (iterative DFS, O(V+E)). Returns node ids in the cycle or null. */
export function findGatingCycle(nodeIds: string[], edges: Edge[]): string[] | null {
  const out = new Map<string, string[]>();
  for (const e of edges) if (own(EDGE_TYPES, e.type) && EDGE_TYPES[e.type].gating) (out.get(e.from) ?? out.set(e.from, []).get(e.from)!).push(e.to);
  const color = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];
  for (const start of nodeIds) {
    if (color.get(start)) continue;
    const it: { id: string; i: number }[] = [{ id: start, i: 0 }];
    color.set(start, 1); stack.push(start);
    while (it.length) {
      const top = it[it.length - 1]!;
      const next = (out.get(top.id) ?? [])[top.i++];
      if (next === undefined) { color.set(top.id, 2); stack.pop(); it.pop(); continue; }
      const c = color.get(next) ?? 0;
      if (c === 1) return [...stack.slice(stack.indexOf(next)), next];
      if (c === 0) { color.set(next, 1); stack.push(next); it.push({ id: next, i: 0 }); }
    }
  }
  return null;
}

/**
 * Runtime validation. Never throws on malformed input; returns structured issues.
 * Semantic cycles (RELATED_TO etc.) are allowed; cycles among gating edges are errors.
 * Rejected edges are excluded from the operational pack but retained in `quarantinedEdges`.
 */
export function validatePack(input: unknown, opts: { externalNodeIds?: ReadonlySet<string> } = {}): ValidationResult {
  const issues: Issue[] = [];
  const err = (code: string, message: string, ref?: string) => issues.push({ level: "error", code, message, ref });
  const warn = (code: string, message: string, ref?: string) => issues.push({ level: "warning", code, message, ref });
  const empty = { schemaVersion: PACK_SCHEMA_VERSION, id: "", subject: "", title: "", sources: [], nodes: [], statements: [], alignments: [], edges: [] } as SubjectPack;
  if (!isObj(input)) { err("pack", "Pack is not an object"); return { ok: false, issues, quarantinedEdges: [], pack: empty }; }
  const p = input as unknown as SubjectPack;
  if (p.schemaVersion !== PACK_SCHEMA_VERSION) err("schema", `Unsupported schemaVersion ${String(p.schemaVersion)}`);
  if (!nonEmpty(p.id)) err("pack-id", "Pack id missing");
  for (const k of ["nodes", "edges", "statements", "alignments", "sources"] as const)
    if (!Array.isArray(p[k])) err("shape", `Missing array: ${k}`);
  if (issues.length) return { ok: false, issues, quarantinedEdges: [], pack: { ...empty, ...p } };

  const sourceIds = new Set<string>();
  p.sources.forEach((s, i) => {
    if (!isObj(s) || !nonEmpty(s.id)) { err("source", `Source #${i} is not a valid object with id`); return; }
    if (sourceIds.has(s.id)) err("duplicate-source", `Duplicate source ${s.id}`, s.id);
    sourceIds.add(s.id);
    if (!nonEmpty(s.url) || !/^https:\/\//.test(s.url)) err("source-url", "Source needs an https URL", s.id);
    if (!nonEmpty(s.title)) err("source-title", "Source needs a title", s.id);
  });

  const stmtIds = new Set<string>();
  p.statements.forEach((s, i) => {
    if (!isObj(s) || !nonEmpty(s.id)) { err("statement", `Statement #${i} is not a valid object with id`); return; }
    if (stmtIds.has(s.id)) err("duplicate-statement", `Duplicate statement ${s.id}`, s.id);
    stmtIds.add(s.id);
    if (!oneOf(STATEMENT_KINDS, s.kind)) err("statement-kind", `Bad kind ${String(s.kind)}`, s.id);
    if (!sourceIds.has(s.sourceId)) err("statement-source", `Unknown source ${String(s.sourceId)}`, s.id);
    if (!validGrade(s.grade)) err("statement-grade", `Bad grade ${String(s.grade)}`, s.id);
    if (!nonEmpty(s.locator)) err("statement-locator", "Missing locator", s.id);
    if (!nonEmpty(s.officialText) && !nonEmpty(s.officialExcerpt) && !nonEmpty(s.paraphrase)) err("statement-text", "Needs official text, excerpt or paraphrase", s.id);
  });

  const ids = new Set<string>();
  p.nodes.forEach((n, i) => {
    if (!isObj(n) || !nonEmpty(n.id)) { err("node-id", `Node #${i} is not a valid object with id`); return; }
    if (ids.has(n.id)) err("duplicate-node", `Duplicate node id ${n.id}`, n.id);
    ids.add(n.id);
    if (!oneOf(NODE_TYPES, n.type)) err("node-type", `Illegal node type ${String(n.type)}`, n.id);
    if (!nonEmpty(n.name)) err("node-name", "Missing name", n.id);
    if (!nonEmpty(n.subject)) err("node-subject", "Missing subject", n.id);
    if (!nonEmpty(n.domain)) err("node-domain", "Missing domain", n.id);
    if (!Array.isArray(n.grades) || !n.grades.length) err("node-grades", "grades must be a non-empty array", n.id);
    else if (!n.grades.every(validGrade)) err("node-grades", `grades must be integers ${GRADE_RANGE.min}–${GRADE_RANGE.max}: ${JSON.stringify(n.grades)}`, n.id);
    else if (new Set(n.grades).size !== n.grades.length) err("node-grades", "duplicate grade", n.id);
    if (n.estimates !== undefined) {
      if (!isObj(n.estimates)) err("estimate", "estimates must be an object", n.id);
      else for (const k of ["difficulty", "importance"] as const)
        if (n.estimates[k] !== undefined && !inUnit(n.estimates[k])) err("estimate", `${k} out of [0,1]`, n.id);
    }
    if (n.sources !== undefined) {
      if (!Array.isArray(n.sources)) err("node-sources", "sources must be an array", n.id);
      else for (const s of n.sources) if (!isObj(s) || !stmtIds.has(s.statementId as string)) err("node-source", `Unknown statement ${isObj(s) ? String(s.statementId) : "?"}`, n.id);
    }
  });

  const seenAlign = new Set<string>();
  p.alignments.forEach((a, i) => {
    if (!isObj(a)) { err("alignment", `Alignment #${i} is not an object`); return; }
    if (!stmtIds.has(a.statementId)) err("dangling-alignment", `Unknown statement ${String(a.statementId)}`, String(a.nodeId));
    if (!ids.has(a.nodeId)) err("dangling-alignment", `Unknown node ${String(a.nodeId)}`, String(a.statementId));
    if (!oneOf(PRECISIONS, a.precision)) err("alignment-precision", `Bad precision ${String(a.precision)}`, String(a.nodeId));
    if (!oneOf(REVIEW_STATUSES, a.reviewStatus)) err("alignment-review", `Bad reviewStatus ${String(a.reviewStatus)}`, String(a.nodeId));
    const k = `${a.statementId}|${a.nodeId}`;
    if (seenAlign.has(k)) warn("duplicate-alignment", `Duplicate alignment ${k}`, String(a.nodeId));
    seenAlign.add(k);
  });

  const quarantinedEdges: ValidationResult["quarantinedEdges"] = [];
  const edgeIds = new Set<string>();
  const valid: Edge[] = [];
  p.edges.forEach((e, i) => {
    if (!isObj(e)) { quarantinedEdges.push({ edge: e, reason: "not an object" }); err("edge", `Edge #${i} is not an object`); return; }
    const reasons: string[] = [];
    if (!nonEmpty(e.id) || edgeIds.has(e.id)) reasons.push(`duplicate or missing edge id ${String(e.id)}`);
    const typeOk = own(EDGE_TYPES, e.type);
    if (!typeOk) reasons.push(`illegal edge type ${String(e.type)}`);
    const external = e.type === "CROSS_CURRICULAR";
    if (!ids.has(e.from)) reasons.push(`dangling from ${String(e.from)}`);
    if (!ids.has(e.to) && !(external && (!opts.externalNodeIds || opts.externalNodeIds.has(e.to)))) reasons.push(`dangling to ${String(e.to)}`);
    if (e.from === e.to) reasons.push("self loop");
    if (!inUnit(e.strength)) reasons.push("strength out of [0,1]");
    if (!nonEmpty(e.rationale)) reasons.push("missing rationale");
    const pv = e.provenance;
    if (!isObj(pv)) reasons.push("missing provenance");
    else {
      if (!inUnit(pv.confidence)) reasons.push("bad confidence");
      if (!oneOf(SOURCE_TYPES, pv.sourceType)) reasons.push(`bad sourceType ${String(pv.sourceType)}`);
      if (!oneOf(REVIEW_STATUSES, pv.reviewStatus)) reasons.push(`bad reviewStatus ${String(pv.reviewStatus)}`);
      if (!Array.isArray(pv.sourceIds)) reasons.push("sourceIds must be an array");
      else for (const s of pv.sourceIds) if (!sourceIds.has(s)) reasons.push(`unknown provenance source ${String(s)}`);
      if (pv.sourceType === "official" && Array.isArray(pv.sourceIds) && !pv.sourceIds.length) reasons.push("official provenance needs a source");
    }
    if (nonEmpty(e.id)) edgeIds.add(e.id);
    const rejected = isObj(pv) && pv.reviewStatus === "rejected";
    if (reasons.length) { quarantinedEdges.push({ edge: e, reason: reasons.join("; ") }); err("edge", reasons.join("; "), String(e.id)); }
    else if (rejected) quarantinedEdges.push({ edge: e, reason: "rejected by review (kept for audit)" });
    else valid.push(e as unknown as Edge);
  });
  const cycle = findGatingCycle([...ids], valid);
  if (cycle) err("gating-cycle", `Prerequisite cycle: ${cycle.join(" -> ")}`, cycle[0]);
  const aligned = new Set(p.alignments.filter(isObj).map((a) => a.nodeId));
  for (const n of p.nodes) if (isObj(n) && nonEmpty(n.id) && !aligned.has(n.id)) warn("unaligned", "Node has no curriculum alignment", n.id);

  return { ok: !issues.some((i) => i.level === "error"), issues, quarantinedEdges, pack: { ...p, edges: valid } };
}
