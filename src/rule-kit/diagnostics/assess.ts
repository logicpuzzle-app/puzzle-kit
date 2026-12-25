import { checkProjection, checkRequest, type CheckMode } from '../programCheck';
import { explainProgram, type ProgramViolation } from '../programViolations';
import type { InstalledProgram } from '../runtime';
import { vertexRows } from '../../constraints/helpers/vertexRows';
import { arrowEvidence, digitEvidence } from './arrows';
import { borderEvidence } from './borders';
import { angleEvidence, diagonalEvidence, triangleEvidence } from './geometry';
import { pathEvidence } from './paths';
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
  switch (input.kind) {
    case 'country': case 'lasso': case 'detour': return pathEvidence(input);
    case 'tatami': case 'photo': case 'chocolate': case 'bends': case 'letters': return borderEvidence(input);
    case 'digits': return digitEvidence(input);
    case 'arrows': return arrowEvidence(input);
    case 'slant': return diagonalEvidence(input);
    case 'triangles': return triangleEvidence(input);
    case 'angles': return angleEvidence(input);
  }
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
  ok: boolean;
  detail?: Promise<ProgramViolation | RelationViolation | undefined>;
};

/** The verdict always comes from the installed worker. Provider diagnostics
 * require a complete report. For the additional relations a local proof can
 * explain a negative verdict without requesting an unsupported report. */
export async function assessProgram(program: InstalledProgram, board: Board, op: CheckMode, signal: AbortSignal,
  details = true): Promise<Result> {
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
