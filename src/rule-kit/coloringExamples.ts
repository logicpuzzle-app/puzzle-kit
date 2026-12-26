import type { createPuzzleStore } from '../store/puzzleStore';
import { borders, lattice } from '../constraints/helpers/lattice';
import { vertexRows } from '../constraints/helpers/vertexRows';
import { vertexClueSlot, vertexSymbol } from '../utils/vertexClueSymbols';
import { boundaryAppearance } from './edgeClues';
import { lineLayout } from './lineSlots';

interface Sample {
  h: number;
  w: number;
  cells: (number | '?' | 'black' | 'white' | null)[];
  vertices?: (0 | 1 | 2 | 3 | 4 | null)[];
  borders?: number[];
}

// First generated problem per preset from the engine pack (see docs/rule-kit.md).
// Only clue positions and borders are included. No saved IDs or answers.
const samples = new Map<string, Sample>([
  ['kurodoko', { h: 5, w: 5,
    cells: [null, null, null, null, null, 5, 5, null, null, null, null, null, null, null, 2, null, null, 6, null, null, 2, null, null, null, null],
  }],
  ['kurotto', { h: 5, w: 5,
    cells: [null, 1, 1, null, null, null, null, null, null, null, null, 4, null, null, 0, null, 4, null, null, 0, 0, null, null, null, null],
  }],
  ['cave', { h: 5, w: 5,
    cells: [null, null, null, null, 3, 5, null, null, null, null, null, null, null, null, null, 4, null, 7, null, null, null, 6, null, 7, null],
  }],
  ['aqre', { h: 5, w: 5,
    cells: [2, null, 1, 2, null, null, 1, 1, 3, null, 0, 1, 2, null, null, 1, 1, null, 0, null, 1, 0, null, null, null],
    borders: [1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 0, 0],
  }],
  ['canalview', { h: 5, w: 5,
    cells: [null, 1, 0, 0, 0, null, 2, 3, 1, 0, null, null, null, null, 4, null, 4, null, 3, null, null, null, null, null, 4],
  }],
  ['chocona', { h: 5, w: 5,
    cells: [2, 2, 0, null, null, null, null, null, 1, null, null, 1, 0, null, 1, 2, null, null, 0, 0, 1, 0, null, null, 1],
    borders: [1, 1, 0, 0, 1, 0, 1, 1, 1, 1, 0, 1, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1],
  }],
  ['context', { h: 5, w: 5,
    cells: [1, 0, null, null, null, 0, 1, 1, 1, 0, 1, null, 1, null, 0, 2, 2, null, 1, null, 1, 2, null, 0, 1],
  }],
  ['minesweeper', { h: 5, w: 5,
    cells: [2, 3, 4, null, 2, null, null, null, null, 3, null, 7, null, 6, null, 3, null, null, 7, null, null, 4, null, null, null],
  }],
  ['norinuri', { h: 5, w: 5,
    cells: [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, 20, null, null, null, 1],
  }],
  ['shimaguni', { h: 5, w: 5,
    cells: [8, null, null, null, null, null, null, null, null, 3, null, null, null, null, null, 2, null, null, null, null, null, null, null, null, null],
    borders: [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 1, 1, 0, 0, 1],
  }],
  ['stostone', { h: 4, w: 4,
    cells: [2, null, 1, 1, null, 1, null, 2, null, null, null, null, 1, null, null, null],
    borders: [0, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1, 0],
  }],
  ['paintarea', { h: 5, w: 5,
    cells: [null, 1, 3, null, 1, 1, 4, 2, null, null, null, 2, null, 2, 1, 1, 4, null, null, null, null, 1, null, 2, 1],
    borders: [1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 0, 1, 0, 0, 1, 0, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1],
  }],
  ['creek', { h: 5, w: 5,
    cells: [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
    vertices: [1, null, 1, 0, 0, 0, 1, 3, 2, null, 2, 1, null, 1, 1, 2, 3, 1, 0, 1, 1, 1, 1, 0, 0, 2, 2, 1, null, 1, null, 1, 1, null, 2, 1],
  }],
  ['aquapelago', { h: 5, w: 5,
    cells: [null, null, null, null, 1, null, null, null, null, null, null, null, null, 1, null, null, 1, null, null, null, null, null, null, '?', null],
  }],
  ['archipelago', { h: 5, w: 5,
    cells: [null, null, null, null, null, 4, null, 2, 2, null, null, 4, null, null, 1, 4, null, 3, '?', null, null, null, 3, null, null],
  }],
  ['cityspace', { h: 5, w: 5,
    cells: [null, null, null, 2, null, 4, 3, null, null, 5, null, null, 4, null, null, 3, 3, null, null, 5, null, null, null, 3, 7],
  }],
  ['cocktail', { h: 5, w: 5,
    cells: [4, null, null, 0, null, 0, null, null, null, null, null, null, 4, null, null, null, null, null, null, null, null, null, null, null, null],
    borders: [0, 0, 1, 0, 1, 0, 1, 0, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1, 1, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 0],
  }],
  ['circlesquare', { h: 5, w: 5,
    cells: ['black', 'white', 'black', null, null, null, null, 'white', null, null, null, 'white', null, null, 'white', null, null, 'black', 'white', null, null, 'white', null, 'black', null],
  }],
  ['yinyang', { h: 6, w: 6,
    cells: [null, null, null, null, null, null, 'white', null, 'white', null, null, null, null, null, null, 'black', null, null, null, null, null, null, null, null, null, null, 'black', null, 'black', null, 'black', null, 'black', null, null, null],
  }],
  ['nuritwin', { h: 5, w: 5,
    cells: [null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null],
    borders: [1, 0, 1, 0, 0, 1, 1, 1, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 1, 0, 0, 1, 0],
  }],
]);

export const hasColoringExample = (provider: string) => samples.has(provider);

export function coloringExample(store: ReturnType<typeof createPuzzleStore>['useStore'], pid: string, provider: string) {
  const { h, w, cells, vertices, borders: sides } = samples.get(provider)!;
  store.getState().newPuzzle({ rows: h, cols: w, gridType: 'square' });
  store.getState().setCurrentSchemaId(pid);
  store.getState().setActiveLayer('problem');
  const state = store.getState();
  const ctx = { ...state, referenceMode: state.useTopology ? 'topology' as const : 'grid' as const };
  const board = lattice(ctx);
  if (!board || board.cells.size !== h*w || cells.length !== h*w) throw Error('Unavailable example board');
  if (sides) {
    const edges = borders(ctx, board, state.puzzle.problem);
    if (!edges) throw Error('Unavailable borders');
    const slots = lineLayout(ctx, board.rows, edges).slots('border');
    if (slots.length !== sides.length) throw Error('Incorrect example borders');
    for (const [i, on] of sides.entries()) {
      if (on && !state.addLine({ layer: 'problem', ...slots[i].placement, ...boundaryAppearance() }))
        throw Error('Unavailable example border');
    }
  }
  if (vertices) {
    const keys = vertexRows(state.grid, state).flat();
    if (keys.length !== vertices.length) throw Error('Incorrect example intersections');
    for (const [slot, n] of vertices.entries()) {
      if (n !== null && !state.addSymbol({ layer: 'problem', cellId: keys[slot], pointType: 'vertex',
        objectKey: vertexClueSlot, symbolType: vertexSymbol(n), rotation: 0, size: 'large', color: '#000000' }))
        throw Error('Unavailable example intersection');
    }
  }
  const keys = board.rows.flat();
  for (const [slot, value] of cells.entries()) {
    if (value === null) continue;
    const common = { layer: 'problem' as const, cellId: keys[slot], size: 'large' as const, color: '#000000' };
    const placed = value === 'white' || value === 'black' ?
      state.addSymbol({ ...common, pointType: 'cell', rotation: 0,
        symbolType: value === 'white' ? 'circle' : 'circle-filled' }) :
      state.addNumber({ ...common, position: 'center', value: String(value) });
    if (!placed) throw Error('Unavailable example clue');
  }
}
