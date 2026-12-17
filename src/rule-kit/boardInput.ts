import { validSheets } from '../constraints/helpers/clueSheets.js';
import { neededDigit, usesWhiteDigits } from '../constraints/helpers/whiteDigits.js';
import { requiredLetters } from '../constraints/helpers/cellLetters.js';
import { validList } from '../constraints/helpers/boardLists.js';
import { validParameters } from '../constraints/helpers/boardCounts.js';
import { isBlackSurface } from '../constraints/helpers/lattice';
import { inDomain, numberDomain } from '../constraints/helpers/numberSpec.js';
import type { PuzzleElements } from '../types/index.js';
import { areaArrowKey } from './areaArrow.js';
import { validStoredRing } from '../constraints/helpers/runValues.js';
import { grayClueColor, type ProgramBoardPlan } from './boardPlan.js';
import { isBoundaryClue } from './cluePlan.js';

export function onlyMarks(elements: PuzzleElements, keys: (keyof PuzzleElements)[]) {
  for (const [key, values] of Object.entries(elements)) {
    if (!keys.includes(key as keyof PuzzleElements) && values && Object.keys(values).length)
      throw Error('Unexpected marks on the rule board');
  }
}

export function validateBoardInput(plan: ProgramBoardPlan, problem: PuzzleElements, area: number) {
  const allowed: (keyof PuzzleElements)[] = ['numbers'];
  if (plan.guide) allowed.push('specials');
  if (plan.outlines) allowed.push('cages');
  else if (plan.typedEdges) allowed.push('lines');
  else if (plan.region) allowed.push('lines', 'walls', 'roomMap');
  const params = problem.ruleParameters;
  if (plan.sheets) {
    allowed.push('ruleParameters');
    if (!params || typeof params !== 'object' || Array.isArray(params) || Object.keys(params).length !== 1 ||
        !Object.hasOwn(params, 'sheets') || !validSheets(plan.sheets, params.sheets, Math.sqrt(area)))
      throw Error('Invalid clue diagrams');
  } else if (plan.list) {
    allowed.push('ruleParameters');
    if (!params || typeof params !== 'object' || Array.isArray(params) ||
        Object.keys(params).length !== 1 || !Object.hasOwn(params, 'list') || !validList(plan.list, params.list, area))
      throw Error('Invalid clue list');
  } else if (plan.count) {
    allowed.push('ruleParameters');
    if (!validParameters(plan.count, params, area)) throw Error('Invalid quota');
    if (usesWhiteDigits(plan.count)) {
      const max = params?.[plan.count] ?? 0;
      if (Object.values(problem.numbers).some(n => neededDigit(n.value) > max))
        throw Error('Circle clue outside the range');
    }
    if (plan.count === 'lineLetters' && Object.values(problem.numbers).some(n =>
      requiredLetters(n.value) > (params?.lineLetters ?? 0))) throw Error('Letter outside the set');
  } else if (params !== undefined) throw Error('Unexpected quota');
  if (plan.outside) allowed.push('rowClues', 'colClues');
  if (plan.vertices.length || plan.symbolReading || plan.ring === 'boundary-runs') allowed.push('symbols');
  if (plan.fixed.length) allowed.push('symbols', 'surfaces');
  onlyMarks(problem, allowed);
  const painted = new Set<string>();
  for (const surface of Object.values(problem.surfaces)) {
    const gray = surface.color.toLowerCase() === grayClueColor && surface.displayMode !== 'dot';
    if (surface.layer !== 'problem' || painted.has(surface.cellId) || !(gray && plan.fixed.includes('gray') ||
        isBlackSurface(surface) && plan.fixed.includes('sea'))) throw Error('Unknown fixed cell');
    painted.add(surface.cellId);
  }
  if (plan.region || plan.typedEdges) for (const line of Object.values(problem.lines)) {
    if (plan.typedEdges ? !isBoundaryClue(line.boundaryClue, plan.pairMode) : line.boundaryClue !== undefined)
      throw Error('Unexpected boundary type');
    if (line.layer !== 'problem' || line.isFree || line.directed || (line.lineTarget !== 'edge' && line.lineTarget !== 'wall') ||
        (line.fromType && line.fromType !== 'vertex') || (line.toType && line.toType !== 'vertex'))
      throw Error('Unexpected line on a room border');
  }
  const placed = new Set<string>();
  const domain = plan.numeric && numberDomain(plan.numeric, area);
  for (const number of Object.values(problem.numbers)) {
    const { cellId, value, position } = number;
    if (placed.has(cellId) || position !== 'center') throw Error('Unexpected or overlapping clues');
    if (plan.ring) {
      if (number.layer !== 'problem' || !validStoredRing(value, plan.ring))
        throw Error('Invalid ring clue');
    } else if (plan.areaArrow) areaArrowKey(number);
    else if (!domain || !inDomain(domain, value)) throw Error('Unsupported number or marker');
    placed.add(cellId);
  }
}
