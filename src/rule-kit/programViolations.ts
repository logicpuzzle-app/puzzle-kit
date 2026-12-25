import { sections } from '../constraints/helpers/sectionLimits';
import { sectionGrid } from './answerPlan';
import { checkProjection, type CheckMode } from './programCheck';
import { sampleRooms, slotRows } from './rooms';
import type { InstalledProgram } from './runtime';
import { structuralKey, type Constraint } from './sets';
import { requestProgram } from './worker';

type Reason = 'section-repeat' | 'empty-cell' | 'star-touch' | 'star-excess' | 'star-blocked' | 'star-short';
export interface ProgramViolation {
  reason: Reason;
  ref: string;
  cells: string[];
}

type Projection = ReturnType<typeof checkProjection>;
type Board = Parameters<typeof checkProjection>[1];
type Profile = { layer: 'shade' | 'value'; refs: Map<Reason, string> };

/** Match only the two installed contracts that report complete diagnostics.
 * References are indexes into the exact document order, independent of genre names. */
export function violationProfile({ board, constraints, doc, collection, branch }: InstalledProgram): Profile | undefined {
  if (!board || branch || collection || doc.solver?.constraints !== constraints) return;
  const keys = constraints.map(structuralKey);
  const ref = (c: Constraint) => {
    const i = keys.indexOf(structuralKey(c));
    return i < 0 ? undefined : '/constraints/' + i;
  };
  if (!ref({ type: 'tool', tool: 'region' })) return;
  if (board.answer === 'number' && board.digits.limit === 'sectionLength' && board.relation === 'one_up::OneUp' &&
      keys.length === 3 && ref({ type: 'output', layer: 'value' })) {
    const section = ref({ type: 'relation', operator: board.relation });
    if (section) return { layer: 'value', refs: new Map([['section-repeat', section], ['empty-cell', section]]) };
  }
  if (board.answer === 'star' && board.clusterSize && keys.length === 5 &&
      ref({ type: 'output', layer: 'shade' }) && ref({ type: 'action', action: 'star' })) {
    const count = ref({ type: 'rule', rule: { type: 'quota', count: 'clusterSize', groups: ['row', 'column', 'room'] } });
    const apart = ref({ type: 'rule', rule: { type: 'separate', neighbors: 'eight' } });
    if (count && apart) return { layer: 'shade', refs: new Map([
      ['star-touch', apart], ['star-short', count], ['star-excess', count], ['star-blocked', count],
    ]) };
  }
}

// These numbers refer only to cells of this solver request. Never sort Kit keys.
const signature = (slots: number[]) => slots.slice().sort((a, b) => a - b).join(',');

function groups({ puzzle, state }: Projection['request'], layer: Profile['layer']) {
  const valid = new Map<Reason, Set<string>>();
  const add = (key: Reason, slots: number[]) => {
    if (!valid.has(key)) valid.set(key, new Set());
    valid.get(key)!.add(signature(slots));
  };
  if (layer === 'value') {
    const { rows, blocked } = sectionGrid(puzzle);
    for (const run of sections(rows, blocked)) {
      const seen = new Map<number, number[]>();
      for (const i of run) {
        const digit = state.value![i];
        if (digit === null) add('empty-cell', [i]);
        else {
          if (!seen.has(digit)) seen.set(digit, []);
          seen.get(digit)!.push(i);
        }
      }
      for (const same of seen.values()) if (same.length > 1) add('section-repeat', same);
    }
  } else {
    const { h, w, borders, clusterSize = 1 } = puzzle;
    const rows = slotRows(h, w);
    const columns = rows[0].map((_, c) => rows.map(row => row[c]));
    for (const group of [...rows, ...columns, ...sampleRooms(h, w, borders)]) {
      const stars = group.filter(i => state.shade![i] === 1);
      const crosses = group.filter(i => state.shade![i] === 0);
      if (stars.length > clusterSize) add('star-excess', stars);
      else if (group.length - crosses.length < clusterSize) add('star-blocked', crosses);
      else if (stars.length < clusterSize) add('star-short', []);
    }
  }
  return valid;
}

function readReport(data: unknown, profile: Profile, { request, rows }: Projection, op: CheckMode): ProgramViolation | undefined {
  if (!data || typeof data !== 'object' || 'error' in data ||
      !('supported' in data) || data.supported !== true || !('complete' in data) || data.complete !== true ||
      !('violations' in data) || !Array.isArray(data.violations) || !data.violations.length) return;
  const cells = rows.flat();
  const marks = request.state[profile.layer];
  if (!marks || marks.length !== cells.length || new Set(cells).size !== cells.length) return;
  const valid = groups(request, profile.layer);
  let first: ProgramViolation | undefined;
  let missing: ProgramViolation | undefined;
  const empty = new Set<string>();
  for (const entry of data.violations) {
    if (!entry || !Array.isArray(entry.places)) return;
    const reason: Reason = entry.rule;
    const ref = profile.refs.get(reason);
    const complete = reason === 'empty-cell' || reason === 'star-short';
    if (!ref || (complete && op !== 'judge') || entry.stage !== (complete ? 'complete' : 'immediate')) return;
    const slots: number[] = [];
    for (const place of entry.places) {
      if (!Array.isArray(place) || place.length !== 2 || place[0] !== profile.layer ||
          !Number.isSafeInteger(place[1]) || place[1] < 0 || place[1] >= cells.length) return;
      slots.push(place[1]);
    }
    if (reason === 'star-touch') {
      const [a, b] = slots;
      const { w } = request.puzzle;
      if (slots.length !== 2 || a === b || marks[a] !== 1 || marks[b] !== 1 ||
          Math.abs(a % w - b % w) > 1 || Math.abs(Math.floor(a / w) - Math.floor(b / w)) > 1) return;
    } else if (!valid.get(reason)?.has(signature(slots))) return;
    if (complete) {
      missing ??= { reason, ref, cells: [] };
      for (const i of slots) empty.add(cells[i]);
    } else first ??= { reason, ref, cells: slots.map(i => cells[i]) };
  }
  // An unfinished section can precede the actual contradiction. Prefer the
  // concrete conflict. Missing digits occur twice (horizontal and vertical).
  return first ?? (missing && { ...missing, cells: [...empty] });
}

/** Optional detail only. A missing or malformed report must preserve the verdict. */
export async function explainProgram(program: InstalledProgram, board: Board, op: CheckMode,
  signal: AbortSignal): Promise<ProgramViolation | undefined> {
  const profile = violationProfile(program);
  if (!profile || signal.aborted) return;
  try {
    // Submission normally fills blanks with zero. Here zero is an explicit
    // cross, so keep blanks distinct and request complete checks separately.
    const view = checkProjection(program, board, 'check');
    const query = { ...view.request, op: 'violations', stage: op === 'check' ? 'immediate' : 'all' };
    const data = await requestProgram(query, signal);
    if (!signal.aborted) return readReport(data, profile, view, op);
  } catch {
    return;
  }
}
