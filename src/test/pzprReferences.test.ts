import { expect, it } from 'vitest';
import { parsePzprv3 } from '../utils/pzprv3Parser';
import { restorePuzzle } from '../store/restorePuzzle';
import { projectBoardReferences } from '../utils/referenceModeMigration';
import { gridEdgeAt } from '../utils/gridReferences';
import { resolveLinePoints } from '../utils/lineReferences';

it('maps horizontal and vertical crosses to the shared border of the intended cells', () => {
  const file = parsePzprv3('pzprv3/mashu/2/2/1 ./. 2/-1/1/-1 0/');
  expect(file.success).toBe(true);
  const { grid, puzzle } = file;
  const input = restorePuzzle({ grid: grid!, state: puzzle! });
  const crosses = Object.values(input.puzzle.answer.symbols);
  expect(crosses.map(x => x.cellId)).toEqual([gridEdgeAt(grid!, 'v', 0, 1), gridEdgeAt(grid!, 'h', 1, 0)]);
  expect(crosses.every(x => x.pointType === 'edge')).toBe(true);
  const view = projectBoardReferences(input, true);
  for (const symbol of Object.values(view.puzzle.answer.symbols)) {
    expect(view.topology.edges.get(symbol.cellId)?.adjacentCells).toHaveLength(2);
  }
  const [line] = Object.values(view.puzzle.answer.lines);
  expect(resolveLinePoints(line, { ...view, useTopology: true })?.map(p => p.type)).toEqual(['cell', 'cell']);
});
