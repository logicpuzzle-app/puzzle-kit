import { lattice } from '../../constraints/helpers/lattice';
import { getLitsBorders } from '../../constraints/helpers/litsBorders';
import type { ConstraintSchema } from '../../constraints/types';
import type { PuzzleStore } from '../../store/slices/types';
import { installedCheck, installedPresetCheck, type ProgramReferences } from '../programProvider';
import { checkProjection, checkRequest, type CheckMode } from '../programCheck';
import { explainProgram, type ProgramViolation } from '../programViolations';
import type { InstalledProgram, RuleRuntime } from '../runtime';
import { vertexRows } from '../../constraints/helpers/vertexRows';
import { algorithm } from '../../algorithms/runtime.js';
import { splitClue } from '../boardPlan';
import { relationProfile, type Anchor, type Evidence, type Input, type LocalReason, type Pair } from './profiles';

type Board = Parameters<typeof checkProjection>[1];
type Projection = ReturnType<typeof checkProjection>;
type Profile = NonNullable<ReturnType<typeof relationProfile>>;

export type LocatedSegment = { kind: 'cell' | 'vertex'; from: string; to: string };
export interface RelationViolation {
  reason: LocalReason;
  ref: string;
  anchor: Anchor;
  cells: string[];
  vertices: string[];
  segments: LocatedSegment[];
}

/** Only for validated request slots. This evidence cannot replace a verdict. */
export function inspectRelation(input: Input): Evidence | undefined {
  const { kind, puzzle: { h, w, cells, borders, vertexClues }, values, judge, numeric } = input;
  const overlays = numeric?.overlay ? cells.map(cell => {
    const clue = splitClue(numeric, cells.length, cell);
    return clue ? [clue.mark, clue.digit === '?' ? 'question' : Number(clue.digit)] : null;
  }) : undefined;
  return algorithm<Evidence>({ inspect: { kind, h, w, cells, borders, vertexClues, overlays, values, judge } }) ?? undefined;
}

function locate(keys: string[], i: number) {
  if (!Number.isSafeInteger(i) || i < 0 || i >= keys.length || typeof keys[i] !== 'string')
    throw Error('Unknown diagnostic location');
  return keys[i];
}

function resolveEvidence(profile: Profile, evidence: Evidence, cells: string[], vertices: string[]): RelationViolation | undefined {
  const { reason } = evidence;
  const anchor = profile.rules.get(reason);
  if (!anchor || new Set(cells).size !== cells.length || new Set(vertices).size !== vertices.length) return;
  const segments: LocatedSegment[] = [];
  const add = (pairs: Pair[] = [], kind: LocatedSegment['kind'], keys: string[]) => {
    const seen = new Set<string>();
    for (const [a, b] of pairs) {
      const slot = JSON.stringify([Math.min(a, b), Math.max(a, b)]);
      if (seen.has(slot)) continue;
      if (a === b) throw Error('Degenerate segment');
      seen.add(slot);
      segments.push({ kind, from: locate(keys, a), to: locate(keys, b) });
    }
  };
  add(evidence.cellSegments, 'cell', cells);
  add(evidence.vertexSegments, 'vertex', vertices);
  return { reason, ref: profile.ref, anchor, segments, cells: evidence.cells.map(i => locate(cells, i)),
    vertices: (evidence.vertices ?? []).map(i => locate(vertices, i)) };
}

// Bind slots in the same reference mode as the board, before sending the
// request. Never translate a slot with metadata from a later board.
function prepare(program: InstalledProgram, board: Board, { request, rows }: Projection, profile: Profile) {
  const { kind, layer } = profile;
  const cells = rows.flat();
  const vertices = layer === 'vertexLine' || layer === 'border' || layer === 'shade'
    ? vertexRows(board.grid, board).flat() : [];
  const fields: Partial<Record<Profile['layer'], (number | null)[]>> = request.state;
  const values = fields[layer];
  if (!values || Object.keys(request.state).length !== 1 || cells.length !== request.puzzle.cells.length) return;
  const input: Input = { kind, values, puzzle: request.puzzle, judge: request.op === 'judge', numeric: program.board?.numeric };
  return () => {
    const proof = inspectRelation(input);
    return proof && resolveEvidence(profile, proof, cells, vertices);
  };
}

type Result = {
  ok?: never;
  partial: 'clear' | 'violation';
  detail?: never;
} | {
  ok: boolean;
  partial?: never;
  detail?: Promise<ProgramViolation | RelationViolation | undefined>;
};

/** Resolve identifiers in this board's selected reference mode. No worker
 * request, constraint projection or answer conversion is needed. */
function readReferences(board: Board): ProgramReferences | null {
  if (board.useTopology && !board.topology) return null;
  const referenceMode = board.useTopology ? 'topology' as const : 'grid' as const;
  const ctx = { grid: board.grid, puzzle: board.puzzle, topology: board.topology, referenceMode };
  const cells = lattice(ctx);
  if (!cells) return null;
  const borders = () => getLitsBorders(ctx, cells);
  return {
    referenceMode, lattice: cells,
    vertexRows: () => vertexRows(board.grid, board),
    roomEdges: borders,
    linkEdges: () => borders()?.edges ?? null,
  };
}

/** A changed set of constraints belongs to the ordinary Kit validator. */
export function isPresetBoard(board: PuzzleStore, schema: ConstraintSchema) {
  return board.currentSchemaId === schema.pid && !board.isSolverMode && !board.isSolving &&
    !Object.keys(board.validationOverrides).length;
}

export async function assessPreset(runtime: RuleRuntime, schema: ConstraintSchema, board: PuzzleStore,
  op: CheckMode, signal: AbortSignal) {
  if (!isPresetBoard(board, schema)) throw Error('Changed preset');
  return installedPresetCheck(runtime, schema, board, op, signal, () => readReferences(board));
}

/** A bound checker owns this verdict. Worker diagnostics apply only to the
 * original worker's projection and must never be mixed with another check. */
export async function assessProgram(program: InstalledProgram, board: Board, op: CheckMode, signal: AbortSignal,
  details = true): Promise<Result> {
  const external = installedCheck(program, board, op, signal, () => readReferences(board));
  if (external) {
    const verdict = await external;
    if (verdict === 'clear' || verdict === 'violation') return { partial: verdict };
    return { ok: verdict === 'correct' || verdict === 'possible' };
  }
  const view = checkProjection(program, board, op);
  const local = details && relationProfile(program);
  let explain: ReturnType<typeof prepare>;
  if (local) {
    try { explain = prepare(program, board, view, local); }
    catch { explain = undefined; }
  }
  const ok = await checkRequest(view.request, signal);
  if (ok || signal.aborted || !details) return { ok };
  if (!local) return { ok, detail: explainProgram(program, board, op, signal) };
  try {
    const issue = explain?.();
    return issue ? { ok, detail: Promise.resolve(issue) } : { ok };
  } catch {
    return { ok };
  }
}
