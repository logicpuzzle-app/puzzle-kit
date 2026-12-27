import { pencilExample } from '../src/constraints/helpers/pencilMarks';
import { wallExample } from '../src/constraints/helpers/wallPipes';
import { roomArrows, roomDirection, sampleDirection } from '../src/constraints/helpers/roomDirections';
import { numberedLineById } from '../src/constraints/schemas/numberedLines';
import { tileById } from '../src/constraints/schemas/tilePuzzles';
import { tileOptions } from '../src/constraints/helpers/answerTiles';
import { terrainById } from '../src/constraints/schemas/terrainLoops';
import { terrainFill } from '../src/constraints/helpers/terrainClues';
import { roomLoopById } from '../src/constraints/schemas/roomLoops';
// The pack supplies only fixture data. No engine JS or WASM runs here.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { customSources, sources, tapaProvider } from './solver-example-sources';
import { viaSDK } from './solver-kit-browser';
import { it } from 'vitest';
import { dotSymbol, guideSymbol, mazeSymbol } from '../src/constraints/helpers/fillMarks';
import { vertexRows } from '../src/constraints/helpers/vertexRows';
import { exampleVertex, type ExampleVertex } from '../src/rule-kit/exampleVertex';
import { divisionById, isPiece } from '../src/constraints/schemas/divisions';
import { divisionLayout } from '../src/constraints/helpers/divisionLayout';
import { pairedSigns, roomSign } from '../src/constraints/helpers/roomSigns';
import { grayClueColor } from '../src/constraints/helpers/cellBackground';
import { chocolateClue, divisionMark } from '../src/constraints/helpers/divisionClues';
import { entryById } from '../src/constraints/schemas/numberEntries';
import { dotTargets, entryMax } from '../src/constraints/helpers/entryClues';
import { coloringById } from '../src/constraints/schemas/coloring';
import { constraintCatalog } from '../src/constraints/ConstraintCatalog';
import { readOutsideSlot, sideAxis } from '../src/constraints/helpers/perimeter';
import { getLitsBorders } from '../src/constraints/helpers/litsBorders';
import { shipExample } from '../src/constraints/helpers/fleet';
import { growthMark, growthArrow } from '../src/constraints/helpers/growth';
import { lattice, pair } from '../src/constraints/helpers/lattice';
import { runDataDrivenValidation } from '../src/constraints/validators';
import { orderedAdjacencies } from '../src/rule-kit/rooms';
import { solverKitUrl, UnsupportedSolverInput } from '../src/solver/sdkInput';
import { solverKitResult } from '../src/solver/sdkResult';
import { createPuzzleStore } from '../src/store/puzzleStore';
import { createEmptyElements } from '../src/store/slices/elements/state';
import { checkEngineInput } from './engine-input';
import { digest, loadManifest } from './pack-input';

interface Sample {
  genre: string;
  h: number;
  w: number;
  cells: (number | string | null)[];
  pieceSize?: number;
  clusterSize?: number;
  alphabet?: string;
  numbers?: number[];
  figures?: import('../src/constraints/helpers/curves').CurveFigure[];
  shapeBank?: string[];
  growthArrows?: number[][];
  borders?: (0 | 1)[];
  vertexClues?: (ExampleVertex | null)[];
  edgeClues?: (keyof typeof dotSymbol | 'wall' | null)[];
  outside?: (number | string | null)[];
}
const { dir, version, runtime } = loadManifest('engine');
const base = createPuzzleStore().useStore.getState().grid;
const directions = new Map([['up', 1], ['down', 2], ['left', 3], ['right', 4]] as const);
function fixture(sample: Sample, pid: string) {
  const division = divisionById.get(pid);
  const { h, w, cells, genre } = sample;
  const borders = genre === 'barns' ? sample.edgeClues?.map(value => {
    assert(value === null || value === 'wall');
    return value === 'wall' ? 1 : 0;
  }) : sample.borders;
  const grid = { ...base, gridType: 'square' as const, rows: h, cols: w, marginTop: 1, marginLeft: 2 };
  const problem = createEmptyElements();
  const ctx = { grid, puzzle: { problem, answer: createEmptyElements() }, topology: null, referenceMode: 'grid' as const };
  const b = lattice(ctx);
  assert(b && b.cells.size === h*w && cells.length === h*w);
  if (genre === 'japanese-sums') {
    assert(sample.numbers?.length && sample.numbers.every((n, i) => n === i + 1));
    problem.ruleParameters = { sumDigits: sample.numbers.length };
  }
  if (genre === 'easy-as-abc') {
    assert(sample.alphabet && 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.startsWith(sample.alphabet));
    problem.ruleParameters = { abcSize: sample.alphabet.length };
  }
  if (sample.figures) problem.ruleParameters = { curves:sample.figures };
  if (sample.shapeBank) problem.ruleParameters = { shapeBank: sample.shapeBank };
  if (sample.clusterSize !== undefined) problem.ruleParameters = { clusterSize: sample.clusterSize };
  const ids = b.rows.flat();
  for (const path of sample.growthArrows ?? []) for (let i = 1; i < path.length; i++) {
    const id = 'stroke-' + Object.keys(problem.lines).length;
    problem.lines[id] = { id, ...growthArrow(ids[path[i-1]],ids[path[i]]) };
  }
  for (const [slot, value] of cells.entries()) {
    if (value === null) continue;
    const fill = genre === 'herugolf' ? undefined : terrainFill(value);
    const common = { cellId: ids[slot], id: 'fixture-' + slot, layer: 'problem' as const, color: '#000000' };
    if (genre === 'battleship') {
      const part = shipExample(value);
      assert(part);
      problem.symbols[common.id] = { ...common, symbolType: part.symbol, rotation:0, pointType:'cell', size:'large' };
    } else if (genre === 'evolmino') {
      assert(value === 'black' || value === 'unused');
      problem.symbols[common.id] = { ...common, symbolType: growthMark[value], rotation: 0, pointType: 'cell', size: 'large' };
    } else if (genre === 'balloon-box' && value === 'gray') {
      problem.surfaces[common.id] = { ...common, color: grayClueColor };
    } else if (genre === 'pencils') {
      const clue = pencilExample(value);
      if (clue.symbol) problem.symbols[common.id] = { ...common, pointType: 'cell', rotation: 0,
        size: 'large', symbolType: clue.symbol };
      else problem.numbers[common.id] = { ...common, position: 'center', size: 'large', value: clue.number };
    } else if (genre === 'school-trip') {
      assert(typeof value === 'string' && (value === 'wall' || /^@[0-4]$/.test(value)));
      problem.numbers[common.id] = { ...common, position: 'center', size: 'large',
        value: value === 'wall' ? '?' : value.slice(1) };
    } else if (genre === 'time-bomb' && value === 'rock') {
      problem.numbers[common.id] = { ...common, position: 'center', size: 'large', value: '0' };
    } else if (genre === 'double-choco') {
      const { gray, number } = chocolateClue(value);
      if (gray) problem.surfaces[common.id] = { ...common, color: grayClueColor };
      if (number) problem.numbers[common.id] = { ...common, position: 'center', size: 'large', value: number };
    } else if (genre === 'roma') {
      problem.numbers[common.id] = { ...common, position: 'center', size: 'large', value: sampleDirection(value) };
    } else if (genre === 'curve-data') {
      problem.numbers[common.id] = { ...common, position:'center', size:'large', value:value === 'unused' ? '#' : String(value) };
    } else if (genre === 'rail-pool') {
      problem.numbers[common.id] = { ...common, position: 'center', size: 'large', value: divisionMark(value,'lengths') };
    } else if (division || genre === 'tontonbeya') {
      problem.numbers[common.id] = { ...common, position: 'center', size: 'large', value: divisionMark(value, division?.clue ?? 'sign') };
    } else if (genre === 'nanameguri') {
      assert(value === 'slash' || value === 'backslash');
      problem.symbols[common.id] = { ...common, pointType: 'cell', rotation: 0, size: 'large',
        symbolType: value === 'slash' ? 'diagonal-slash' : 'diagonal-backslash' };
    } else if (genre === 'moon-or-sun') {
      assert(value === 'sun' || value === 'moon');
      problem.symbols[common.id] = { ...common, pointType: 'cell', rotation: 0, size: 'medium',
        symbolType: value === 'sun' ? 'circle' : 'circle-filled' };
    } else if (fill) {
      problem.surfaces[common.id] = { ...common, color: fill };
    } else if (['double-back', 'ring-ring'].includes(genre) && value === 'unused' || genre === 'akari' && value === 'wall' || genre === 'simple-loop' && value === 'unused') {
      problem.surfaces[common.id] = common;
    } else if (genre === 'bosanowa' && value === 'circle' || genre === 'putteria' && value === 'cross') {
      problem.symbols[common.id] = { ...common, pointType: 'cell', rotation: 0, size: 'large', symbolType: value };
    } else if (genre === 'tapa') {
      const values = String(value).split(',').map(Number);
      (problem.tapaClues ??= {})[common.id] = { cellId: common.cellId, values };
    } else if (genre === 'kakuro') {
      const sums = value === 'unused' ? ['?', '?'] : String(value).replace(/^seq:/, '').split(',');
      assert.equal(sums.length, 2);
      const [vertical, horizontal] = sums.map(n => n === '?' ? null : Number(n));
      (problem.clueCells ??= {})[common.id] = { id: common.id, cellId: common.cellId, horizontal, vertical };
    } else if (genre === 'light-and-shadow') {
      const plain = value === 'white' || value === 'black';
      const black = String(value).startsWith('black');
      problem.numbers[common.id] = { ...common, position: 'center', size: 'medium',
        value: plain ? '?' : String(value).replace(/^black:/, ''), clueShade: black ? 'black' : 'white' };
    } else if (genre === 'nuri-maze' || genre === 'sansa-road') {
      const symbolType = mazeSymbol[value as keyof typeof mazeSymbol];
      assert(symbolType);
      problem.symbols[common.id] = { ...common, pointType: 'cell', rotation: 0, size: 'large', symbolType };
    } else if (genre === 'coffee-milk' || genre === 'guide-arrow' || genre === 'no-three' || genre === 'kurarin' || genre === 'tetro-chain-k') {
      const symbolType = genre === 'guide-arrow'
        ? guideSymbol[value as keyof typeof guideSymbol] : dotSymbol[value as keyof typeof dotSymbol];
      assert(symbolType);
      problem.symbols[common.id] = { ...common, pointType: 'cell', rotation: 0, size: 'large', symbolType };
    } else if (genre === 'tents' && value === 'tree') {
      problem.symbols[common.id] = { ...common, pointType: 'cell', rotation: 0, size: 'large', symbolType: 'treePine' };
    } else if (['masyu', 'statue-park', 'yin-yang', 'circles-and-squares', 'isowatari', 'snake'].includes(genre)) {
      assert(value === 'white' || value === 'black');
      problem.symbols[common.id] = { ...common, pointType: 'cell', rotation: 0, size: 'large',
        symbolType: value === 'white' ? 'circle-empty' : 'circle-filled' };
    } else {
      const number = { ...common, position: 'center' as const, size: 'medium' as const };
      if (genre === 'castle-wall') {
        problem.numbers[common.id] = { ...number, ...wallExample(value) };
      } else if (genre === 'slalom' || genre === 'loop-special' || genre === 'herugolf' || genre === 'building-walk') {
        problem.numbers[common.id] = { ...number, value: value === 'circle' ? '?' : String(value) };
      } else if (genre === 'yajisan-sokoban' && (value === 'box' || value === 'wall')) {
        problem.numbers[common.id] = { ...number, value, direction: 0 };
      } else if (genre === 'hebi-ichigo' && value === 'wall') {
        problem.numbers[common.id] = { ...number, value: '?', direction: 0 };
      } else if (genre === 'yajisan-sokoban' || genre === 'hotaru-beam' || genre === 'hebi-ichigo' || genre === 'yajilin' || genre === 'tetro-chain-y' || genre === 'yajisan-kazusan') {
        const [name, count] = String(value).split(':');
        const direction = directions.get(name as Parameters<typeof directions.get>[0]);
        assert(direction && /^\d+$/.test(count));
        problem.numbers[common.id] = { ...number, value: count, direction };
      } else {
        problem.numbers[common.id] = { ...number, value: value === 'circle' ? (genre === 'mintonette' ? '?' : '○') : value === 'question' || value === 'sea' || genre === 'shakashaka' && value === 'wall' ? '?' : String(value) };
      }
    }
  }
  for (const [slot, clue] of (sample.outside ?? []).entries()) {
    if (clue === null) continue;
    const pos = readOutsideSlot(h, w, slot);
    assert(pos);
    if (genre === 'easy-as-abc' || genre === 'cross-the-streams' || genre === 'japanese-sums') {
      assert(typeof clue === 'string');
      const hint = { side: pos.side, text: clue.replace(/^seq:/, ''), values: [] };
      if (sideAxis(pos.side) === 'col') (problem.colClues ??= {})[slot] = { ...hint, col: pos.index };
      else (problem.rowClues ??= {})[slot] = { ...hint, row: pos.index };
      continue;
    }
    const values = String(clue).replace(/^seq:/, '').split(',').map(n => n === '?' ? '?' as const : Number(n));
    if (sideAxis(pos.side) === 'col') (problem.colClues ??= {})[slot] = { col: pos.index, side: pos.side, values };
    else (problem.rowClues ??= {})[slot] = { row: pos.index, side: pos.side, values };
  }
  if (sample.edgeClues && genre !== 'barns') {
    const slots = dotTargets(ctx, b);
    assert(slots && slots.size === sample.edgeClues.length);
    for (const [cellId, slot] of slots) {
      const clue = sample.edgeClues[slot];
      if (clue === null) continue;
      assert(clue !== 'wall');
      const id = 'edge-clue-' + slot;
      problem.symbols[id] = { id, cellId, layer: 'problem', pointType: 'edge', rotation: 0, size: 'large',
        color: '#000000', symbolType: dotSymbol[clue] };
    }
  }
  if (sample.vertexClues) {
    const vertices = vertexRows(grid).flat();
    assert.equal(sample.vertexClues.length, vertices.length);
    for (const [slot, value] of sample.vertexClues.entries()) {
      if (value === null) continue;
      const id = 'vertex-clue-' + slot;
      problem.symbols[id] = { id, cellId: vertices[slot], layer: 'problem', pointType: 'vertex',
        ...exampleVertex(genre, value), color: '#000000', rotation: 0, size: 'large' };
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

// On large boards these SDK searches may exceed the interactive deadline.
// Build every request even in the fast run. Count timeouts separately from solutions.
const slowWalks = new Set(['firewalk', 'forestwalk', 'morningwalk', 'waterwalk']);
const includeSlow = process.env.RULE_KIT_SLOW_WALKS === '1';
const extended = process.env.RULE_KIT_EXTENDED === '1';

async function verify(pid: string, samples: Sample[], manifest = version) {
  const failures: string[] = [];
  const deferred: number[] = [], timedOut: number[] = [];
  let solved = 0, unsupported = 0, rejectedEdits = 0, requiredCells = 0, givenBorders = 0;
  for (const [index, sample] of samples.entries()) {
    const { grid, problem } = fixture(sample, pid);
    if (pid === 'sudoku' && ![4, 6, 9, 16, 25].includes(sample.w) ||
        pid === 'yajisoko' && sample.cells.includes('wall') ||
        pid === 'tasquare' && sample.cells.includes(0)) {
      assert.throws(() => solverKitUrl(pid, grid, problem), UnsupportedSolverInput);
      unsupported++;
      continue;
    }
    try {
      const url = solverKitUrl(pid, grid, problem);
      const largeWalk = slowWalks.has(pid) && Math.max(sample.h, sample.w) > 6;
      if (largeWalk && !includeSlow) {
        deferred.push(index + 1);
        continue;
      }
      const mayTimeOut = largeWalk || pid === 'firefly';
      const deadline = mayTimeOut && extended ? 120_000 : 30_000;
      const result = await viaSDK(url, deadline);
      if (mayTimeOut && result.status === 'aborted' && result.elapsedMs >= deadline) {
        timedOut.push(index + 1);
        continue;
      }
      assert.equal(result.status, 'ok');
      const answer = solverKitResult(pid, grid, problem, result);
      assert.equal(answer.status, 'solved');
      assert(answer.answer);
      const schema = constraintCatalog.getSchema(pid)!;
      const check = runDataDrivenValidation({ problem, answer: answer.answer }, grid, schema, {}, null, 'grid');
      assert(check.complete, JSON.stringify(check));
      if (isPiece(divisionById.get(pid)?.clue)) {
        // Promote a wall to a given and ask the public SDK again. Do not
        // compare annotation IDs across requests, only their live edges.
        const printed = structuredClone(problem);
        const [first, ...rest] = Object.values(answer.answer.lines);
        assert(first?.edgeId);
        printed.lines[first.id] = { ...first, layer: 'problem', color: '#000000' };
        const reply = await viaSDK(solverKitUrl(pid, grid, printed));
        const again = solverKitResult(pid, grid, printed, reply);
        assert.equal(again.status, 'solved');
        assert(again.answer);
        assert.deepEqual(new Set(Object.values(again.answer.lines).map(l => l.edgeId)), new Set(rest.map(l => l.edgeId)));
        assert(runDataDrivenValidation({ problem: printed, answer: again.answer }, grid, schema, {}, null, 'grid').complete);
        givenBorders++;
      }
      // A Sukoro '?' is a printed, occupied position. Ask the SDK to solve
      // again with those positions printed. The rendered answer must agree.
      if (pid === 'sukoro' && Object.keys(answer.answer.numbers).length) {
        const marked = structuredClone(problem);
        for (const { cellId, id } of Object.values(answer.answer.numbers)) {
          marked.symbols[id] = { cellId, id, layer: 'problem', color: '#000000', rotation: 0,
            symbolType: 'text-clue:?', size: 'large', pointType: 'cell' };
          requiredCells++;
        }
        const reply = await viaSDK(solverKitUrl(pid, grid, marked));
        const again = solverKitResult(pid, grid, marked, reply);
        assert.equal(again.status, 'solved');
        assert(again.answer);
        const numbers = (a: typeof problem) => new Map(Object.values(a.numbers).map(n => [n.cellId, n.value]));
        assert.deepEqual(numbers(again.answer), numbers(answer.answer));
      }
      // An independent negative control for each unique SDK solution.
      // A single flipped free cell must break at least one checked rule.
      const entry = entryById.get(pid);
      const strokes = pid === 'kurarin' || pid === 'kouchoku' || pid === 'shugaku' && Object.keys(answer.answer.lines).length > 0 || pid === 'castle' || pid === 'yajisoko' || pid === 'firefly' || numberedLineById.has(pid) || divisionById.has(pid) || roomLoopById.has(pid) || terrainById.has(pid);
      const tile = tileById.get(pid);
      if (coloringById.has(pid) || entry || tile || strokes || pid === 'hebiichigo' || pid === 'ayeheya') {
        if (pid === 'kurarin') {
          // A white note is not a Kurarin answer tool. Removing a fill
          // leaves a legal board with an unvisited square.
          const changed = structuredClone(answer.answer);
          const [first] = Object.keys(changed.surfaces);
          if (first) {
            delete changed.surfaces[first];
            const bad = runDataDrivenValidation({ problem, answer: changed }, grid, schema, {}, null, 'grid');
            assert(!bad.complete && bad.errors.some(e => e.failcode === 'fillLoopDegree'), JSON.stringify(bad));
          }
        }
        if (pid === 'lapaz') {
          const changed = structuredClone(answer.answer);
          const [first] = Object.keys(changed.surfaces);
          assert(first);
          delete changed.surfaces[first];
          const bad = runDataDrivenValidation({ problem, answer: changed }, grid, schema, {}, null, 'grid');
          assert(!bad.complete && bad.errors.some(e => e.failcode === 'divideDomino'));
        }
        const edited = structuredClone(answer.answer);
        if (tile) {
          const symbol = Object.values(edited.symbols)[0];
          assert(symbol);
          const other = tileOptions(tile.kind).find(t => t.symbol !== symbol.symbolType);
          assert(other);
          symbol.symbolType = other.symbol;
        } else if (strokes) {
          const [id] = Object.keys(edited.lines);
          if (!id && pid === 'narrowfence') {
            // A mask can separate every room. In that case split an actual
            // usable region rather than removing an absent wall.
            const layout = divisionLayout({ grid, puzzle: { problem, answer: edited },
              topology: null, referenceMode: 'grid' }, 'sign');
            const edgeId = layout?.allowed.values().next().value;
            assert(edgeId !== undefined);
            edited.lines.extra = { id: 'extra', layer: 'answer', edgeId, lineTarget: 'wall',
              style: 'solid', thickness: 'normal', color: '#000000' };
          } else {
            assert(id);
            delete edited.lines[id];
          }
        } else if (pid === 'hebiichigo') {
          const n = Object.values(edited.numbers)[0];
          assert(n);
          delete edited.numbers[n.id];
        } else if (entry) {
          const n = Object.values(edited.numbers)[0];
          if (n && entry.clue === 'sums') {
            delete edited.numbers[n.id];
            edited.surfaces.bad = { id: 'bad', layer: 'answer', cellId: n.cellId, color: '#000000' };
          } else if (n && entry.clue === 'directions') {
            const direction = roomDirection(n.value);
            assert(direction >= 1 && direction <= 4);
            n.value = roomArrows[direction % 4];
          } else if (n && entry.clue === 'signs') {
            assert(roomSign(n.value));
            n.value = pairedSigns[roomSign(n.value) % pairedSigns.length];
          } else if (n && entry.clue === 'abc') {
            assert(sample.alphabet && sample.alphabet.includes(n.value));
            n.value = sample.alphabet[(sample.alphabet.indexOf(n.value) + 1) % sample.alphabet.length];
          } else if (n) n.value = String(Number(n.value) % entryMax(entry.clue, sample.h, sample.w) + 1);
          else {
            // Some examples need only confirmed blanks. Fill one of them.
            const blank = Object.values(edited.surfaces)[0];
            assert(blank);
            delete edited.surfaces[blank.id];
            edited.numbers.bad = { id: 'bad', layer: 'answer', color: '#000000', cellId: blank.cellId,
              value: entry.clue === 'abc' ? 'A' : '1', size: 'large', position: 'center' };
          }
        } else {
          const mark = Object.values(edited.surfaces)[0];
          assert(mark);
          mark.displayMode = mark.displayMode === 'dot' ? 'fill' : 'dot';
        }
        const bad = runDataDrivenValidation({ problem, answer: edited }, grid, schema, {}, null, 'grid');
        assert(!bad.complete && bad.errors.some(e => e.failcode !== 'unavailable'), JSON.stringify(bad));
        rejectedEdits++;
      }
      solved++;
    } catch (err) {
      failures.push('#' + (index + 1) + ' ' + (err instanceof Error ? err.message : String(err)));
    }
  }
  console.log(JSON.stringify({ version: manifest, pid, solved, unsupported, rejectedEdits, requiredCells, givenBorders,
    deferred, timedOut, failed: failures.length }));
  assert.equal(solved + unsupported + deferred.length + timedOut.length + failures.length, samples.length);
  assert.deepEqual(failures, []);
  assert(solved > 0);
}

it.each(sources)('checks %s examples against the %s preset via solver-kit', async (genre, pid) => {
  const program = runtime.programs.find(p => p.doc.id === genre);
  const examples: Sample[] = JSON.parse(readFileSync(join(dir, 'data', genre + '.json'), 'utf8'));
  assert(program && examples.length && examples.length === program.examples.base);
  assert(examples.every(sample => sample.genre === genre));
  const selected = genre === 'five-cells' || genre === 'pentominous'
    ? examples.filter(s => (s.pieceSize ?? 5) === (pid === 'fourcells' || pid === 'tetrominous' ? 4 : 5)) : examples;
  assert(selected.length > 0);
  await verify(pid, selected);
}, includeSlow || extended ? 1_800_000 : 600_000);

// Several collections share the genre "custom". Use the exact record and
// its verified data asset, never just the first row with that genre.
it.each(customSources)('checks %s examples against the %s preset via solver-kit', async (record, pid) => {
  const matching = runtime.programs.filter(p => p.doc.id === 'custom' && p.doc.recordId === record);
  assert.equal(matching.length, 1);
  const [program] = matching;
  const hash = program.exampleDigest;
  assert(hash && /^[a-f0-9]{64}$/.test(hash));
  const bytes = readFileSync(join(dir, 'data', 'kit', hash + '.json'));
  assert.equal(digest(bytes), hash);
  const file: { data: Sample[] } = JSON.parse(bytes.toString());
  const checkInput = checkEngineInput(program, file, false);
  for (const [index, sample] of file.data.entries()) {
    const { h, w, cells, borders } = sample;
    checkInput(index + 1, { h, w, cells, borders });
  }
  await verify(pid, file.data);
});

const hasTapa = existsSync(join(process.env.RULE_KIT_TAPA_DIR ?? 'public/rule-tapa', 'manifest.json'));
it.skipIf(!hasTapa)('checks standard square Tapa examples via solver-kit', async () => {
  const pack = loadManifest('tapa');
  const program = pack.runtime.programs.find(p => p.doc.id === 'tapa-tapa');
  type Entry = { w: number; h: number; clues: [number, number[]][]; topo: string; m: string };
  const examples: Entry[] = JSON.parse(readFileSync(join(pack.dir, 'data/tapa.json'), 'utf8'));
  assert(program && examples.length && examples.length === program.examples.base);
  await verify(tapaProvider, examples.map(({ w, h, clues, topo, m }) => {
    assert(topo === 'square' && m === 'shade');
    const cells = Array<string | null>(w * h).fill(null);
    for (const [index, runs] of clues) {
      assert.equal(cells[index], null);
      cells[index] = runs.join(',');
    }
    return { genre: 'tapa', w, h, cells };
  }), pack.version);
});
