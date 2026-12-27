import type { PuzzleElements } from '../../types';
import { cellLabels, plainCellNumbers, type Lattice } from './lattice.js';
import { onlyLoopFields } from './roomLoopLayout.js';
import { lifts, stopClue } from './floorMarks.js';

const validDigits = (value: string, max: number) => /^[1-9]\d{0,3}$/.test(value) && Number(value) <= max;

function centered(b: Lattice, problem: PuzzleElements, building: boolean) {
  if (b.cells.size !== b.h*b.w || !onlyLoopFields(problem, building ? ['numbers','ruleParameters'] : ['numbers']) ||
      !plainCellNumbers(problem, 'problem') ||
      Object.values(problem.numbers).some(n => n.sightOrder !== undefined || n.clueShade !== undefined)) return null;
  const values = cellLabels(b, problem);
  return values && values.size === Object.keys(problem.numbers).length ? values : null;
}

export function buildingClues(b: Lattice, problem: PuzzleElements) {
  const cells = centered(b, problem, true);
  const params = problem.ruleParameters;
  if (!cells || params !== undefined && (!params || typeof params !== 'object' || Array.isArray(params) ||
      Object.keys(params).some(k => k !== 'unlimitedFloors' || typeof params.unlimitedFloors !== 'boolean'))) return null;
  const labels = new Map<string, number>();
  const start: string[] = [], goal: string[] = [];
  for (const [id, value] of cells) {
    const clue = stopClue(value);
    if (clue) {
      (clue.stop === 'start' ? start : goal).push(id);
      if (clue.floor) labels.set(id, Number(clue.floor));
      continue;
    }
    const lift = lifts.findIndex(mark => mark === value);
    if (lift >= 0) labels.set(id,-lift-1);
    else if (validDigits(value,4094)) labels.set(id, Number(value));
    else return null;
  }
  return { start, goal, labels, unlimited: params?.unlimitedFloors ?? false };
}

export function golfClues(b: Lattice, problem: PuzzleElements) {
  const cells = centered(b, problem, false);
  if (!cells) return null;
  const labels = new Map<string, number>(), water = new Set<string>();
  for (const [id,value] of cells) {
    if (value === 'water') water.add(id);
    else if (value === 'hole') labels.set(id,0);
    else if (value === '?') labels.set(id,-1);
    else if (validDigits(value,4095)) labels.set(id,Number(value));
    else return null;
  }
  return { labels, water };
}
