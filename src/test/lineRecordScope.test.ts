import { expect, it } from 'vitest';
import { createPuzzleStore } from '../store/puzzleStore';
import { resolveLinePoints } from '../utils/lineReferences';
import { restoreLayerToPuzzleElements } from '../utils/puzzleExport';
import { generateLineId, parseLineId } from '../utils/lineNormalization';
import fixture from '../../e2e/fixtures/slitherlink-opaque-board.json';

const style = { style: 'solid', thickness: 'normal', layer: 'problem', color: '#000000' } as const;

it('preserves explicit endpoint types on reload without inventing a drawing target', () => {
  const data = structuredClone(fixture);
  const line = { ...style, id: 'k', from: 'cell-0-0', fromType: 'vertex', to: 'c', toType: 'vertex' };
  const store = createPuzzleStore().useStore;
  data.state.problem.lines = { k: line };
  // The key belongs to both a vertex and a cell.
  expect(store.getState().importPuzzle(JSON.stringify(data).replaceAll('vertex-99-99', 'cell-0-0'))).toBe(true);
  const stored = store.getState().puzzle.problem.lines.k;
  expect(stored).toEqual(line);
  expect(resolveLinePoints(stored, store.getState())?.[0].type).toBe('vertex');
});

it('keeps both legacy records whose dashed endpoint strings collide', () => {
  const p = restoreLayerToPuzzleElements({ edges: {
    x: { ...style, id: 'x', from: 'd-e', to: 'f' },
    y: { ...style, id: 'y', from: 'd', to: 'e-f' },
  } }, 'problem');
  expect(Object.values(p.lines)).toHaveLength(2);
  expect(Object.values(p.lines).every(l => l.lineTarget === 'edge')).toBe(true);
});

it('keeps drawing direction and separate record identities for unique legacy endpoints', () => {
  const store = createPuzzleStore().useStore;
  const file = JSON.stringify(fixture).replaceAll('"c"', '"d-e"').replaceAll('"b|c"', '"f"')
    .replaceAll('"β"', '"d"').replaceAll('"v/8"', '"e-f"');
  expect(store.getState().importPuzzle(file)).toBe(true);
  const add = (from: string, to: string) => store.getState().addLine({ ...style, directed: true, from, to });
  const x = add('f', 'd-e'), y = add('e-f', 'd');
  expect(x).toBeTruthy();
  expect(y).toBeTruthy();
  expect(y).not.toBe(x);
  expect(store.getState().puzzle.problem.lines[x]).toMatchObject({ from: 'f', to: 'd-e' });
  expect(add('f', 'd-e')).toBe(x);
  expect(add('a|b', 'd')).toBe('');
  expect(add('missing', 'e-f')).toBe('');
  expect(Object.keys(store.getState().puzzle.problem.lines)).toHaveLength(2);
});

it('round trips explicit pair tokens and refuses ambiguous legacy tokens', () => {
  const x = generateLineId('d-e', 'f'), y = generateLineId('d', 'e-f');
  expect(x).not.toBe(y);
  expect(parseLineId(x)).toEqual(['d-e', 'f']);
  expect(parseLineId(y)).toEqual(['d', 'e-f']);
  expect(parseLineId('line-d-e-f')).toBeNull();
});
