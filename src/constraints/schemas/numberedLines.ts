import type { ConstraintSchema, InputMode, NumberedLine } from '../types';

interface Preset {
  pid: NumberedLine | 'coffeemilk';
  name: string;
  genre: string;
  key: string;
  checks: string[];
}

export const numberedLines: readonly Preset[] = [
  { pid: 'curvedata', name: 'Curve Data', genre: 'curve-data', key: 'rule-0133',
    checks: ['curveAvailable', 'curveWall', 'curveCover', 'curveClue', 'curveMatch'] },
  { pid: 'balloon', name: 'Balloon Box', genre: 'balloon-box', key: 'balloon-box',
    checks: ['balloonRect', 'balloonWalls', 'balloonStrings', 'balloonTies', 'balloonArea', 'balloonTouch'] },
  { pid: 'slalom', name: 'Slalom', genre: 'slalom', key: 'rule-0006',
    checks: ['slalomStart', 'slalomLoop', 'slalomWall', 'slalomStraight', 'slalomOnce', 'slalomOrder'] },
  { pid: 'pencils', name: 'Pencils', genre: 'pencils', key: 'rule-0049',
    checks: ['pencilTrace', 'pencilBody', 'pencilOutline', 'pencilClue', 'pencilLength'] },
  { pid: 'bdwalk', name: 'Building Walk', genre: 'building-walk', key: 'rule-0385',
    checks: ['floorEnds','floorPath','floorVisit','floorLimit','floorChange'] },
  { pid: 'herugolf', name: 'Herugolf', genre: 'herugolf', key: 'rule-0015',
    checks: ['golfBalls','golfPath','golfStrokes'] },
  { pid: 'loopsp', name: 'Loop Special', genre: 'loop-special', key: 'rule-0091',
    checks: ['pipeDegree', 'pipeShape', 'pipeCircle', 'pipeNumber'] },
  { pid: 'armyants', name: 'Army Ants', genre: 'army-ants', key: 'rule-0163',
    checks: ['antPaths', 'antWalls', 'antLabels', 'antMissing', 'antRanks', 'antOrder'] },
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
  const ants = pid === 'armyants';
  const rooms = ants || pid === 'curvedata';
  const balloon = pid === 'balloon';
  const pencils = pid === 'pencils';
  const tips: InputMode[] = ['pencil-up', 'pencil-down', 'pencil-left', 'pencil-right'];
  const edit: InputMode[] = balloon ? ['balloon-gray', 'number'] : pencils ? ['number', ...tips] : rooms ? ['border', 'number'] : pid === 'coffeemilk' ? ['circle-unshade', 'circle-shade', 'circle-gray'] : ['number'];
  const play: InputMode[] = balloon ? ['line', 'border'] : pencils ? ['line', 'border', ...tips] : islands || ants ? ['line', 'number', 'peke'] : ['line', 'peke'];
  const text = (key: string) => ({
    title: 'constraint.numberedLine.' + key + '.title',
    description: 'constraint.numberedLine.' + key + '.description',
  });
  return {
    pid, name, nameKey: 'puzzle.' + pid, grid: 'square',
    gridStyle: edge ? 'dots' : 'normal', frameStyle: edge ? 'none' : 'thick',
    lineTarget: edge ? 'edge' : 'cell',
    inputModes: { edit: [...edit, 'clear'], play: [...play, 'clear'] },
    problem: [{ id: pid + '.clues', scope: 'problem', ...text(pid), targets: rooms ? ['cell', 'border'] : ['cell'],
      toolPalette: edit, ...(pid !== 'coffeemilk' && { input: { numberedLine: pid, ...(rooms && { rooms: 'grid' as const }) } }) }],
    answer: [{ id: pid + '.lines', scope: 'answer', ...text(pid + 'Play'),
      targets: pencils || balloon ? ['cell', 'edge', 'border'] : islands || ants ? ['edge', 'cell'] : ['edge'], toolPalette: play,
      ...(ants && { input: { numbers: { min: 1, max: 4095 }, lockGivens: true } }),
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
