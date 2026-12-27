import type { ConstraintSchema, InputMode, NumberedLine } from '../types';

interface Preset {
  pid: NumberedLine | 'coffeemilk';
  name: string;
  genre: string;
  key: string;
  checks: string[];
}

export const numberedLines: readonly Preset[] = [
  { pid: 'timebomb', name: 'Time Bomb', genre: 'time-bomb', key: 'rule-0281',
    checks: ['bombPaths', 'bombSteps', 'bombContact', 'bombRocks'] },
  { pid: 'coffeemilk', name: 'Coffee Milk', genre: 'coffee-milk', key: 'rule-0401',
    checks: ['coffeeStraight', 'coffeeNeighbors', 'coffeeGray', 'coffeeBalance'] },
  { pid: 'mintonette', name: 'Mintonette', genre: 'mintonette', key: 'mintonette',
    checks: ['mintonCover', 'mintonPair', 'mintonTurns'] },
  { pid: 'litherslink', name: 'Litherslink', genre: 'litherslink', key: 'rule-0413',
    checks: ['litherDegree', 'litherSeparate', 'litherForest', 'litherCounts'] },
  { pid: 'nuriloop', name: 'Nurikabe Loop', genre: 'nurikabe-loop', key: 'rule-0355',
    checks: ['nuriCycle', 'nuriAvoid', 'nuriRegions', 'nuriAreas'] },
  { pid: 'keywest', name: 'Key West', genre: 'key-west', key: 'rule-0341',
    checks: ['westNumbers', 'westBridges', 'westDifferent', 'westConnected'] },
];

export const numberedLineById = new Map<string, Preset>(numberedLines.map(p => [p.pid, p]));

function schema({ pid, name, checks }: Preset): ConstraintSchema {
  const edge = pid === 'litherslink';
  const islands = pid === 'keywest';
  const edit: InputMode[] = pid === 'coffeemilk' ? ['circle-unshade', 'circle-shade', 'circle-gray'] : ['number'];
  const play: InputMode[] = islands ? ['line', 'number', 'peke'] : ['line', 'peke'];
  const text = (key: string) => ({
    title: 'constraint.numberedLine.' + key + '.title',
    description: 'constraint.numberedLine.' + key + '.description',
  });
  return {
    pid, name, nameKey: 'puzzle.' + pid, grid: 'square',
    gridStyle: edge ? 'dots' : 'normal', frameStyle: edge ? 'none' : 'thick',
    lineTarget: edge ? 'edge' : 'cell',
    inputModes: { edit: [...edit, 'clear'], play: [...play, 'clear'] },
    problem: [{ id: pid + '.clues', scope: 'problem', ...text(pid), targets: ['cell'],
      toolPalette: edit, ...(pid !== 'coffeemilk' && { input: { numberedLine: pid } }) }],
    answer: [{ id: pid + '.lines', scope: 'answer', ...text(pid + 'Play'),
      targets: islands ? ['edge', 'cell'] : ['edge'], toolPalette: play,
      ...(islands && { input: { numbers: { min: 0, max: 4 }, lockGivens: true } }),
    }],
    validation: checks.map(check => ({
      id: pid + '.' + check, scope: 'validation', defaultOn: true, ...text(check),
      targets: edge && check !== 'litherCounts' ? ['vertex'] : ['cell'],
      pzpr: { pid, checklist: [check], failcodes: [check] },
    })),
  };
}

export const numberedLineSchemas = numberedLines.map(schema);
