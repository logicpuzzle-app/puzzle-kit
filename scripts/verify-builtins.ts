// The pack supplies only fixture data. No engine JS or WASM runs here.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { it } from 'vitest';
import { constraintCatalog } from '../src/constraints/ConstraintCatalog';
import { getLitsBorders } from '../src/constraints/helpers/litsBorders';
import { lattice, pair } from '../src/constraints/helpers/lattice';
import { runDataDrivenValidation } from '../src/constraints/validators';
import { orderedAdjacencies } from '../src/rule-kit/rooms';
import { solveBuiltIn } from '../src/solver/kernel';
import { createPuzzleStore } from '../src/store/puzzleStore';
import { createEmptyElements } from '../src/store/slices/elements/state';
import { loadManifest } from './pack-input';

interface Sample {
  genre: string;
  h: number;
  w: number;
  cells: (number | string | null)[];
  borders?: (0 | 1)[];
}
const { dir, version, runtime } = loadManifest('engine');
const base = createPuzzleStore().useStore.getState().grid;
const directions = new Map([['up', 1], ['down', 2], ['left', 3], ['right', 4]] as const);
const sources = [
  ['slitherlink', 'slither'], ['masyu', 'mashu'], ['yajilin', 'yajilin'],
  ['heyawake', 'heyawake'], ['nurikabe', 'nurikabe'], ['nurimisaki', 'nurimisaki'],
] as const;

function fixture(sample: Sample) {
  const { h, w, cells, borders, genre } = sample;
  const grid = { ...base, gridType: 'square' as const, rows: h, cols: w, marginTop: 1, marginLeft: 2 };
  const problem = createEmptyElements();
  const ctx = { grid, puzzle: { problem, answer: createEmptyElements() }, topology: null, referenceMode: 'grid' as const };
  const b = lattice(ctx);
  assert(b && b.cells.size === h*w && cells.length === h*w);
  const ids = b.rows.flat();
  for (const [slot, value] of cells.entries()) {
    if (value === null) continue;
    const common = { cellId: ids[slot], id: 'fixture-' + slot, layer: 'problem' as const, color: '#000000' };
    if (genre === 'masyu') {
      assert(value === 'white' || value === 'black');
      problem.symbols[common.id] = { ...common, pointType: 'cell', rotation: 0, size: 'large',
        symbolType: value === 'white' ? 'circle-empty' : 'circle-filled' };
    } else {
      const number = { ...common, position: 'center' as const, size: 'medium' as const };
      if (genre === 'yajilin') {
        const [name, count] = String(value).split(':');
        const direction = directions.get(name as Parameters<typeof directions.get>[0]);
        assert(direction && /^\d+$/.test(count));
        problem.numbers[common.id] = { ...number, value: count, direction };
      } else {
        problem.numbers[common.id] = { ...number, value: value === 'question' ? '?' : String(value) };
      }
    }
  }
  if (borders) {
    const geometry = getLitsBorders(ctx, b);
    const sides = orderedAdjacencies(b.rows);
    assert(geometry && sides.length === borders.length);
    for (const [slot, [a, c]] of sides.entries()) {
      if (!borders[slot]) continue;
      const edge = geometry.between.get(pair(a, c));
      assert(edge);
      const id = 'divider-' + slot;
      problem.lines[id] = { id, layer: 'problem', edgeId: edge.id, from: edge.from, to: edge.to,
        fromType: 'vertex', toType: 'vertex', lineTarget: 'wall', style: 'solid', thickness: 'normal', color: '#000000' };
    }
  }
  return { grid, problem };
}

it.each(sources)('solves every %s pack example with the local %s kernel', (genre, pid) => {
  const program = runtime.programs.find(p => p.doc.id === genre);
  const schema = constraintCatalog.getSchema(pid);
  const examples: Sample[] = JSON.parse(readFileSync(join(dir, 'data', genre + '.json'), 'utf8'));
  assert(program && schema && examples.length && examples.length === program.examples.base);
  for (const [i, sample] of examples.entries()) {
    assert.equal(sample.genre, genre);
    const { grid, problem } = fixture(sample);
    const solved = solveBuiltIn(pid, grid, problem);
    assert.equal(solved.status, 'solved', genre + ' #' + (i + 1) + ' ' + (solved.error ?? solved.status));
    assert(solved.answer);
    const check = runDataDrivenValidation({ problem, answer: solved.answer }, grid, schema, {}, null, 'grid');
    assert(check.complete, JSON.stringify({ genre, i, check }));
  }
  console.log(JSON.stringify({ version, genre, solved: examples.length }));
});
