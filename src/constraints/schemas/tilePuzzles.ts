import { tileOptions } from '../helpers/answerTiles.js';
import type { ConstraintSchema, InputMode, TilePuzzle } from '../types.js';

interface TilePreset {
  pid: string;
  genre: string;
  key: string;
  name: string;
  kind: TilePuzzle;
  checks: string[];
}

export const tilePuzzles: readonly TilePreset[] = [
  { pid: 'gokigen', genre: 'slant', key: 'rule-0113', name: 'Slant', kind: 'slant',
    checks: ['slantComplete', 'slantDegree', 'slantCycle'] },
  { pid: 'shakashaka', genre: 'shakashaka', key: 'rule-0013', name: 'Shakashaka', kind: 'shakashaka',
    checks: ['shakaTriangle', 'shakaCount', 'shakaRectangles'] },
  { pid: 'slashpack', genre: 'slash-pack', key: 'rule-0517', name: 'Slash Pack', kind: 'slashPack',
    checks: ['slashEndpoint', 'slashRegions'] },
];
export const tileById = new Map(tilePuzzles.map(p => [p.pid, p]));
export const tileChecks = tilePuzzles.flatMap(p => p.checks);

function schema({ pid, name, kind, checks }: TilePreset): ConstraintSchema {
  const vertices = kind === 'slant';
  const edit: InputMode[] = vertices ?
    ['intersection-0', 'intersection-1', 'intersection-2', 'intersection-3', 'intersection-4'] :
    ['number', 'clear'];
  const shapes = tileOptions(kind).map(t => t.symbol);
  const text = (key: string) => ({
    title: 'constraint.tiles.' + key + '.title', description: 'constraint.tiles.' + key + '.description',
  });
  return {
    pid, name, nameKey: 'puzzle.' + pid, grid: 'square', gridStyle: 'normal', frameStyle: 'thick',
    inputModes: { edit, play: [...shapes, 'clear'] },
    problem: [{
      id: pid + '.clues', scope: 'problem', ...text(kind), targets: [vertices ? 'vertex' : 'cell'],
      input: { tiles: kind }, toolPalette: edit,
    }],
    answer: [{
      id: pid + '.marks', scope: 'answer', ...text(kind === 'shakashaka' ? 'triangles' : 'diagonals'),
      input: { lockGivens: !vertices }, targets: ['cell'], states: [...shapes, 'none'], toolPalette: shapes,
    }],
    validation: checks.map(check => ({
      id: pid + '.' + check, scope: 'validation', defaultOn: true, ...text(check),
      targets: ['cell'], pzpr: { pid, checklist: [check], failcodes: [check] },
    })),
  };
}

export const tileSchemas = tilePuzzles.map(schema);
