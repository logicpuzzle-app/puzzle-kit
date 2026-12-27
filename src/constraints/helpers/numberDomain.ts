import { directionClues, roomArrows } from './roomDirections.js';
import { upperBound } from '../../algorithms/bounds.js';
import { pairedSigns } from './roomSigns.js';
import { abcLetters, entryMax } from './entryClues.js';
import { numberedLineProfile, entryProfile, clueNumbers } from '../inputProfile.js';
import { siteMark, siteRole, type SiteMark } from './digitSites.js';
import { placedCellHint, type SymbolReading } from './cellHints.js';
import { usesWhiteDigits } from './whiteDigits.js';
import { letterSet } from './cellLetters.js';
import { readCount } from './boardCounts.js';
import type { DataLayerType, NumberPosition } from '../../types';
import { litsReferenceMode, type LitsContext } from './litsBorders';
import { sectionLimits } from './sectionLimits.js';
import { partitionRooms } from './rooms';
import { connectedCells } from '../../algorithms/slots.js';
import { lattice, pair } from './lattice';
import { districtRankLimit, gridDigitMax, numberDomain, sharesDigit, type NumberDomain, type NumberSpec } from './numberSpec.js';

export { inDomain, nextDigit, numberDomain, type NumberDomain, type NumberSpec } from './numberSpec.js';

type Board = LitsContext & {
  currentSchemaId: string | null;
  workspaceSymbolReading?: SymbolReading;
  workspaceNumbers?: Partial<Record<DataLayerType, NumberSpec>>;
};

function activeRoomSize(board: Board, cellId: string, layer: DataLayerType) {
  const part = partitionRooms(board);
  const label = part?.roomOf.get(cellId);
  if (!part || label === undefined) return 0;
  const excluded = new Set<string>();
  for (const mark of Object.values(board.puzzle.problem.symbols)) {
    const blocked = board.workspaceSymbolReading === 'wall-arrows'
      ? !!placedCellHint(mark, board.workspaceSymbolReading)
      : mark.symbolType === 'line-d2' && mark.rotation === 0;
    if (mark.pointType !== 'cell' || !blocked ||
        mark.layer !== 'problem' || !part.b.cells.has(mark.cellId) || excluded.has(mark.cellId)) return 0;
    excluded.add(mark.cellId);
  }
  // A new given replaces the exclusion at its own site. The player may
  // never use that site. Other exclusions can split the room in either mode.
  if (layer === 'problem') excluded.delete(cellId);
  const active = part.rooms.get(label)!.filter(key => !excluded.has(key));
  const rooms = connectedCells(part.b, active, (a, b) => !part.borders.blocked.has(pair(a, b)));
  return rooms?.find(room => room.includes(cellId))?.length ?? 0;
}

export function inputDomain(board: Board, layer: DataLayerType | null, cellId?: string | null, position?: NumberPosition) {
  if (!layer) return;
  if (layer === 'answer' && board.currentSchemaId === 'hebiichigo') {
    const wall = cellId != null && Object.values(board.puzzle.problem.numbers).some(n => n.cellId === cellId);
    return { min: 1, max: wall ? 0 : 5, marks: [] } as NumberDomain;
  }
  if (layer === 'answer' && numberedLineProfile(board.currentSchemaId) === 'armyants') {
    const fixed = cellId != null && Object.values(board.puzzle.problem.numbers)
      .some(n => n.cellId === cellId && n.value !== '?');
    return { min: 1, max: fixed ? 0 : 4095, marks: [] } as NumberDomain;
  }
  if (layer === 'answer' && numberedLineProfile(board.currentSchemaId) === 'keywest') {
    const fixed = cellId != null && Object.values(board.puzzle.problem.numbers).some(n => n.cellId === cellId);
    return { min: 0, max: fixed ? 0 : 4, marks: [] } as NumberDomain;
  }
  const kind = entryProfile(board.currentSchemaId);
  if (kind) {
    const { rows, cols } = board.grid;
    const { problem } = board.puzzle;
    const fixed = cellId != null && Object.values(problem.numbers).some(n =>
      n.cellId === cellId && !(kind === 'directions' && n.value === '?'));
    const mark = cellId != null && Object.values(problem.symbols).some(s => s.pointType === 'cell' && s.cellId === cellId);
    const locked = layer === 'problem' ? kind === 'dots' : fixed ||
      cellId != null && (kind === 'spot' && mark || kind === 'circles' && !mark);
    if (kind === 'directions') return { min: 1, max: 0, marks: locked ? [] :
      layer === 'problem' ? directionClues : roomArrows } as NumberDomain;
    if (kind === 'signs') return { min: 1, max: 0, marks: locked ? [] :
      layer === 'problem' ? [...pairedSigns, '?'] : pairedSigns } as NumberDomain;
    if (kind === 'abc') {
      const letters = locked ? '' : abcLetters(problem, rows, cols);
      return { min: 1, max: letters.length, marks: [...letters], letters: 'white' } as NumberDomain;
    }
    return { min: 1, max: locked ? 0 : entryMax(kind, rows, cols, problem), marks: [] } as NumberDomain;
  }
  const spec = board.currentSchemaId === null ? board.workspaceNumbers?.[layer] :
    layer === 'problem' ? clueNumbers(board.currentSchemaId) : undefined;
  if (!spec) return;
  if (board.currentSchemaId === 'curvedata') return { ...spec, max: board.puzzle.problem.ruleParameters?.curves?.length ?? 0 };
  const { rows, cols } = board.grid;
  if (spec.sight && position === 'corner') return { ...spec, min: 1, max: upperBound('area', rows, cols), marks: [] };
  if (layer === 'problem' && spec.clueFrame === 'bend' && board.puzzle.problem.ruleParameters?.shape === 'l-route')
    return { ...spec, max: 0 };
  const given = layer === 'answer' && cellId != null && Object.values(board.puzzle.problem.numbers)
    .some(n => n.position === 'center' && n.cellId === cellId && !sharesDigit(board.workspaceNumbers?.problem, n.value));
  if (usesWhiteDigits(spec.limit)) {
    const max = readCount(spec.limit, board.puzzle.problem.ruleParameters?.[spec.limit], rows * cols);
    return { ...spec, marks: !max ? [] : given ? ['?'] : spec.marks, max: max ?? 0 };
  }
  if (layer === 'answer' && cellId != null && (
    spec.blockedBy === 'cross' && Object.values(board.puzzle.problem.symbols).some(s =>
      s.pointType === 'cell' && s.cellId === cellId && s.symbolType === 'cross') ||
    spec.blockedBy === 'wall' && Object.values(board.puzzle.problem.surfaces).some(s => s.cellId === cellId)
  )) return { ...spec, min: 1, max: 0, marks: [] };
  if (given || (spec.pairSymbols && (cellId == null || !Object.values(board.puzzle.problem.cages)
    .some(pair => pair.cells.length === 2 && pair.cells.includes(cellId))))) return { ...spec, marks: [], min: 1, max: 0 };
  if (spec.letters && cellId != null && (
    Object.values(board.puzzle.problem.symbols).some(s => s.pointType === 'cell' && s.cellId === cellId) ||
    Object.values(board.puzzle.problem.surfaces).some(s => s.cellId === cellId)
  )) return { ...spec, marks: [], max: 0 };
  if (spec.limit === 'lineLetters') {
    const count = readCount(spec.limit, board.puzzle.problem.ruleParameters?.lineLetters, rows * cols);
    return { ...spec, marks: count ? ['0', '?', ...letterSet(count)] : [], max: 0 };
  }
  if (spec.limit === 'lineDigits') {
    const max = readCount(spec.limit, board.puzzle.problem.ruleParameters?.lineDigits, rows * cols);
    return max === undefined ? { ...spec, marks: [], max: 0 } : { ...spec, max };
  }
  if (spec.sites) {
    const b = lattice({ ...board, referenceMode: litsReferenceMode(board) });
    if (!b || cellId == null || !b.cells.has(cellId)) return { ...spec, max: 0 };
    const marks = new Map<string, SiteMark>();
    for (const s of Object.values(board.puzzle.problem.symbols)) {
      const mark = siteMark(spec.sites, s);
      if (!mark || !b.cells.has(s.cellId) || marks.has(s.cellId)) return { ...spec, max: 0 };
      marks.set(s.cellId, mark);
    }
    if (siteRole(spec.sites, marks.get(cellId) ?? null) === 'unused') return { ...spec, max: 0 };
    return { ...spec, max: spec.sites === 'stones' ? marks.size : gridDigitMax(spec, rows, cols) };
  }
  if (spec.limit === 'activeCells') {
    const b = lattice({ ...board, referenceMode: litsReferenceMode(board) });
    const blocked = new Set<string>();
    if (!b || cellId == null || !b.cells.has(cellId)) return { ...spec, max: 0 };
    for (const mark of Object.values(board.puzzle.problem.symbols)) {
      if (mark.pointType !== 'cell' || mark.symbolType !== 'line-d2' || mark.rotation !== 0 ||
          !b.cells.has(mark.cellId) || blocked.has(mark.cellId) || mark.layer !== 'problem') return { ...spec, max: 0 };
      blocked.add(mark.cellId);
    }
    if (layer === 'problem') blocked.delete(cellId);
    return { ...spec, max: blocked.has(cellId) ? 0 : upperBound('activeCells', 1, b.cells.size, blocked.size) };
  }
  if (spec.limit === 'activeRoomSize') {
    return { ...spec, max: cellId == null ? 0 : activeRoomSize(board, cellId, layer) };
  }
  if (spec.limit === 'sectionLength') {
    const part = partitionRooms({ ...board, referenceMode: litsReferenceMode(board) });
    if (!part || cellId == null || !part.b.cells.has(cellId) || part.b.rows.some(row => row.length !== cols))
      return { ...spec, max: 0 };
    const limits = sectionLimits(part.b.rows, (a, b) =>
      part.borders.blocked.has(pair(a, b)) || part.roomOf.get(a) !== part.roomOf.get(b));
    return { ...spec, max: limits.get(cellId) ?? 0 };
  }
  if (spec.limit === 'roomSize' || spec.limit === 'districtRank') {
    // A boundary edit, an import or undo may change membership without
    // changing the selected cell. Resolve it afresh for every input.
    const part = cellId == null ? null : partitionRooms(board);
    const room = cellId == null ? undefined : part?.roomOf.get(cellId);
    const area = room === undefined ? 0 : part!.rooms.get(room)?.length ?? 0;
    return { ...spec, max: spec.limit === 'districtRank' ? districtRankLimit(area) : area };
  }
  return numberDomain(spec, gridDigitMax(spec, rows, cols));
}
