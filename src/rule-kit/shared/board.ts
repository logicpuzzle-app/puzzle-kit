import type { LitsContext } from '../../constraints/helpers/litsBorders';
import { checkedLayers, solution } from './answer';
import { blankInput, problemMarks, readProblem, requireInput } from './marks';
import { acceptedBoard, sampleData, type InputModule, type InputProfile } from './profile';
import { inputTargets } from './targets';
import type { CellSample } from '../boardPlan';
import type { PuzzleStore } from '../../store/slices/types';

export function inputContext(state: Pick<PuzzleStore, 'puzzle' | 'grid' | 'useTopology' | 'topology'>): LitsContext {
  const { puzzle, grid, useTopology, topology } = state;
  return { puzzle, grid, topology, referenceMode: useTopology ? 'topology' : 'grid' };
}

export function openInputs(state: PuzzleStore, spec: InputProfile, api: InputModule | undefined, sample?: CellSample) {
  requireInput(api);
  const board = inputTargets(inputContext(state), spec);
  const data = sample ? sampleData(sample) : blankInput(api, spec, board.h, board.w);
  requireInput(data.h === board.h && data.w === board.w);
  const source = acceptedBoard(api, spec, data);
  checkedLayers(spec, api, source, board);
  return problemMarks(board, spec, data);
}

export function inputProjection(ctx: LitsContext, spec: InputProfile, api?: InputModule) {
  requireInput(api);
  const mapping = inputTargets(ctx, spec);
  const { board, data, refs } = readProblem(mapping, spec, api, ctx.puzzle.problem);
  const layout = checkedLayers(spec, api, board, mapping);
  return { mapping, refs, layout, board, data, result: (raw: unknown) => solution(layout, raw) };
}
