import { algorithm } from '../../algorithms/runtime.js';
import type { PuzzleElements } from '../../types';
import type { CurveFigure, RuleParameters } from './boardCounts.js';
import { unusedSquare } from './divisionClues.js';
import { cellLabels, plainCellNumbers, type Lattice } from './lattice.js';
import { onlyLoopFields } from './roomLoopLayout.js';

export type { CurveFigure } from './boardCounts.js';

export type Segment = [number,number,number,number];
interface CurveModel {
  strokes: Segment[];
  figure: CurveFigure;
  code: string;
}

export function curveFrame(figure: CurveFigure, size: number) {
  return algorithm<{ figure:CurveFigure; sites:Segment[] }>({ curveFrame: { figure, size } });
}

export function draftCurve(figure: CurveFigure) {
  return algorithm<CurveModel[]>({ curveModels: [figure] })?.[0];
}

/** The editor may trim an unfinished drawing. Stored dimensions and edge
 * positions must already be valid. Only the order of segments is irrelevant. */
export function curveModels(settings: RuleParameters | undefined) {
  if (settings !== undefined && (!settings || typeof settings !== 'object' || Array.isArray(settings) ||
      Object.keys(settings).some(k => k !== 'curves'))) return null;
  const curves = settings && Object.hasOwn(settings, 'curves') ? settings.curves : [];
  if (!Array.isArray(curves) || curves.length > 4096) return null;
  const list = algorithm<CurveModel[]>({ curveModels: curves });
  return list && list.length === curves.length &&
    list.every(({figure}, i) => figure.h === curves[i].h && figure.w === curves[i].w) ? list : null;
}

export function curveClues(b: Lattice, problem: PuzzleElements) {
  if (b.cells.size !== b.h * b.w || !onlyLoopFields(problem, ['numbers','lines','roomMap','ruleParameters']) ||
      !plainCellNumbers(problem,'problem') || Object.values(problem.numbers)
        .some(n => n.clueShade !== undefined || n.sightOrder !== undefined)) return null;
  const values = cellLabels(b, problem);
  const models = curveModels(problem.ruleParameters);
  if (!values || values.size !== Object.keys(problem.numbers).length || !models) return null;
  const labels = new Map<string, number>();
  const unused = new Set<string>();
  for (const [cell, value] of values) {
    if (value === unusedSquare) unused.add(cell);
    else if (value === '?') labels.set(cell, -1);
    else if (/^[1-9]\d{0,3}$/.test(value) && Number(value) <= models.length) labels.set(cell, Number(value));
    else return null;
  }
  return { models, labels, unused };
}
