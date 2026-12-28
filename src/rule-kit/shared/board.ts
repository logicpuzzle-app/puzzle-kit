import type { LitsContext } from '../../constraints/helpers/litsBorders';
import { checkedLayers, solution } from './answer';
import { blankInput, problemMarks, readProblem, requireInput } from './marks';
import { acceptedBoard, sampleData, type InputModule, type InputProfile } from './profile';
import { pointDomain } from './pointDomain';
import { vertexSegments } from './vertexSegments';
import { hexInput, hexLayout } from './hexLayout';
import { panelLayout } from './panels.js';
import { bindHex, bindPanels, bindPoints, bindSegments, inputTargets, type InputTargets } from './targets';
import type { CellSample } from '../boardPlan';
import type { PuzzleStore } from '../../store/slices/types';

export function inputContext(state: Pick<PuzzleStore, 'puzzle' | 'grid' | 'useTopology' | 'topology'>): LitsContext {
  const { puzzle, grid, useTopology, topology } = state;
  return { puzzle, grid, topology, referenceMode: useTopology ? 'topology' : 'grid' };
}

function resolveAnswers(mapping: InputTargets, spec: InputProfile, api: InputModule, board: ReturnType<typeof acceptedBoard>) {
  if (spec.topology === 'paired-square') return bindPanels(mapping, panelLayout(board, api, api.genreOptions(spec.genre, board)));
  if (hexInput(spec.topology)) return bindHex(mapping, hexLayout(board, api, api.genreOptions(spec.genre, board)));
  if (spec.vertexSegments) return bindSegments(mapping, vertexSegments(board, api, api.genreOptions(spec.genre, board)));
  return spec.topology === 'pairs' ? bindPoints(mapping, pointDomain(board, api.genreOptions(spec.genre, board))) : mapping;
}

export function openInputs(state: PuzzleStore, spec: InputProfile, api: InputModule | undefined, sample?: CellSample) {
  requireInput(api);
  const board = inputTargets(inputContext(state), spec);
  const data = sample ? sampleData(sample) : blankInput(api, spec, board.h, board.w);
  requireInput(data.h === board.h && data.w === board.w);
  const source = acceptedBoard(api, spec, data);
  checkedLayers(spec, api, source, resolveAnswers(board, spec, api, source));
  return problemMarks(board, spec, data);
}

export function inputProjection(ctx: LitsContext, spec: InputProfile, api?: InputModule) {
  requireInput(api);
  const grid = inputTargets(ctx, spec);
  const { board, data, refs } = readProblem(grid, spec, api, ctx.puzzle.problem);
  const mapping = resolveAnswers(grid, spec, api, board);
  const layout = checkedLayers(spec, api, board, mapping);
  return { mapping, refs, layout, board, data, result: (raw: unknown) => solution(layout, raw) };
}
