import { readFileSync } from 'node:fs';
import type { PuzzleExport, TapaClue } from '../../src/types';

export function ringClueFile(clue: Omit<TapaClue, 'cellId'>) {
  const path = 'e2e/fixtures/nurimisaki-opaque-board.json';
  const { version, grid, topologySettings, constraintSettings } = JSON.parse(readFileSync(path, 'utf8')) as PuzzleExport;
  function at(row: number, col: number) {
    const matches = topologySettings!.topology!.cells.filter(([, c]) =>
      c.index?.[0] === row && c.index[1] === col);
    if (matches.length !== 1 || matches[0][0] !== matches[0][1].id) throw Error('Missing or ambiguous test cell');
    return matches[0][0];
  }
  const color = '#000000';
  const one = (id: string, col: number) => ({ id, cellId: at(0, col), color, position: 'center', size: 'large', value: '1' });
  const black = (id: string, row: number, col: number) => ({ id, cellId: at(row, col), color });
  return {
    version, grid, topologySettings, metadata: { title: 'Tapa' },
    constraintSettings: { ...constraintSettings, currentSchemaId: 'tapa' },
    state: {
      problem: {
        tapaClues: { hint: { cellId: at(0, 1), ...clue } },
        numbers: { left: one('left', 0), right: one('right', 2) },
      },
      answer: { surfaces: {
        west: black('west', 1, 0), east: black('east', 1, 2),
        bottom: black('bottom', 2, 1), sw: black('sw', 2, 0), se: black('se', 2, 2),
      } },
    },
  };
}
