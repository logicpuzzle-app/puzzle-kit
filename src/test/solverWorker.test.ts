import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { solverSlots } from '../solver/gridSlots';
import { solverKitUrl } from '../solver/sdkInput';
import { solverKitResult } from '../solver/sdkResult';
import { parsePuzzlinkUrl } from '../utils/penpaCompat';

// Execute the exact upstream module loaded by the SDK's Worker, without
// relying on browser support in the unit suite. Browser tests cover the SDK.
async function solve(path: string, canonicalWalls = false) {
  const puzzle = parsePuzzlinkUrl('https://puzz.link/p?' + path)!;
  expect(puzzle).not.toBeNull();
  const { grid, state: { problem } } = puzzle;
  if (!canonicalWalls) {
    for (const wall of Object.values(problem.lines).filter(line => line.lineTarget === 'wall')) {
      problem.walls[wall.id] = wall;
      delete problem.lines[wall.id];
    }
  }
  const pid = puzzle.puzzleType;
  const url = solverKitUrl(pid, grid, problem);
  const pkg = resolve('public/solver-kit/pkg');
  const { initSync, solve_url_first } = await import(/* @vite-ignore */ pkg + '/solver_wasm.js');
  initSync({ module: readFileSync(pkg + '/solver_wasm_bg.wasm') });
  const raw = JSON.parse(solve_url_first(url));
  const result = solverKitResult(pid, grid, problem, { kind: pid, status: 'ok', solutions: raw.solutions,
    answerKind: raw.solutions === '0' ? null : 'full', engine: 'kit', raw, elapsedMs: 0 });
  return { ...result, slots: solverSlots(grid) };
}

test.each(['1', '.'])('bundled Nurikabe preserves the last clue %s and solves the cross', async last => {
  const result = await solve('nurikabe/3/3/1g1i1g' + last);
  expect(result.status).toBe('solved');
  const cells = Object.values(result.answer!.surfaces).map(cell => cell.cellId);
  const { cell } = result.slots;
  expect(cells).toHaveLength(5);
  expect(new Set(cells)).toEqual(new Set([cell(0, 1), cell(1, 0), cell(1, 1), cell(1, 2), cell(2, 1)]));
});

test('bundled Nurikabe rejects adjacent single-cell islands', async () => {
  expect((await solve('nurikabe/2/2/1111')).status).toBe('unsolvable');
});

test('bundled Heyawake respects canonical and legacy room walls', async () => {
  const legacy = await solve('heyawake/2/2/o8010');
  const canonical = await solve('heyawake/2/2/o8010', true);
  expect(legacy.status).toBe('solved');
  expect(Object.values(legacy.answer!.surfaces).map(cell => cell.cellId)).toEqual([legacy.slots.cell(0, 1)]);
  expect(canonical.status).toBe('solved');
  expect(canonical.answer).toEqual(legacy.answer);
});
