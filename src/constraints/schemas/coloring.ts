import type { ConstraintRule, ConstraintSchema, FillClue, InputMode } from '../types';

export interface Coloring {
  pid: string;
  name: string;
  genre: string;
  key: string;
  clue: FillClue;
  min: number;
  max?: number;
  checks: string[];
}

// key and genre label the local menu. They do not authorize binding an
// imported rule document or replacing an installed constraint set.
export const colorings: readonly Coloring[] = [
  { pid: 'kurodoko', name: 'Kurodoko', genre: 'kurodoko', key: 'rule-0011',
    clue: 'white', min: 1, checks: ['fillGiveWhite', 'fillSight', 'fillSeparate', 'fillWhite'] },
  { pid: 'kurotto', name: 'Kurotto', genre: 'kurotto', key: 'rule-0031',
    clue: 'circle', min: 0, checks: ['fillGiveWhite', 'fillTouch'] },
  { pid: 'cave', name: 'Cave', genre: 'cave', key: 'rule-0048',
    clue: 'white', min: 1, checks: ['fillGiveWhite', 'fillSight', 'fillWhite', 'fillEdge'] },
  { pid: 'aqre', name: 'Aqre', genre: 'aqre', key: 'rule-0221',
    clue: 'total', min: 0, checks: ['fillTotal', 'fillBlack', 'fillRun'] },
  { pid: 'canalview', name: 'Canal View', genre: 'canal-view', key: 'rule-0193',
    clue: 'white', min: 0, checks: ['fillGiveWhite', 'fillCanal', 'fillBlack', 'fillDarkSquare'] },
  { pid: 'chocona', name: 'Chocona', genre: 'chocona', key: 'rule-0054',
    clue: 'total', min: 0, checks: ['fillSome', 'fillTotal', 'fillRectangle'] },
  { pid: 'context', name: 'Context', genre: 'context', key: 'rule-0411',
    clue: 'free', min: 0, max: 4, checks: ['fillSome', 'fillContext', 'fillSeparate', 'fillWhite'] },
  { pid: 'minesweeper', name: 'Minesweeper', genre: 'minesweeper', key: 'rule-0111',
    clue: 'white', min: 0, max: 8, checks: ['fillGiveWhite', 'fillMines'] },
  { pid: 'norinuri', name: 'Norinuri', genre: 'norinuri', key: 'rule-0367',
    clue: 'white', min: 1, checks: ['fillGiveWhite', 'fillPairs', 'fillArea'] },
  { pid: 'shimaguni', name: 'Shimaguni', genre: 'shimaguni', key: 'rule-0032',
    clue: 'total', min: 1, checks: ['fillTotal', 'fillRoomSome', 'fillOnePiece', 'fillNoContact', 'fillDifferent'] },
  { pid: 'stostone', name: 'Stostone', genre: 'stostone', key: 'rule-0033',
    clue: 'total', min: 1, checks: ['fillTotal', 'fillRoomSome', 'fillOnePiece', 'fillNoContact', 'fillGravity'] },
  { pid: 'paintarea', name: 'Paintarea', genre: 'paintarea', key: 'rule-0099',
    clue: 'sides', min: 0, max: 4, checks: ['fillRoomColor', 'fillSides', 'fillBlack', 'fillDarkSquare', 'fillLightSquare'] },
  { pid: 'creek', name: 'Creek', genre: 'creek', key: 'rule-0030',
    clue: 'vertex', min: 0, max: 4, checks: ['fillSome', 'fillVertex', 'fillWhite'] },
  { pid: 'aquapelago', name: 'Aquapelago', genre: 'aquapelago', key: 'aquapelago',
    clue: 'island', min: 1, checks: ['fillSeparate', 'fillCornerArea', 'fillWhite', 'fillLightSquare'] },
  { pid: 'archipelago', name: 'Archipelago', genre: 'archipelago', key: 'archipelago',
    clue: 'island', min: 1, checks: ['fillIslandArea', 'fillChain'] },
  { pid: 'cityspace', name: 'City Space', genre: 'city-space', key: 'city-space',
    clue: 'white', min: 1, checks: ['fillGiveWhite', 'fillSight', 'fillWhite', 'fillTree', 'fillSome', 'fillBars'] },
  { pid: 'cocktail', name: 'Cocktail Lamp', genre: 'cocktail-lamp', key: 'rule-0285',
    clue: 'total', min: 0, checks: ['fillTotal', 'fillOnePiece', 'fillNoContact', 'fillCornerNetwork', 'fillDarkSquare'] },
  { pid: 'circlesquare', name: 'Circles and Squares', genre: 'circles-and-squares', key: 'rule-0499',
    clue: 'dots', min: 0, checks: ['fillCircles', 'fillSome', 'fillBlack', 'fillDarkSquare', 'fillSquares'] },
  { pid: 'yinyang', name: 'Yin-Yang', genre: 'yin-yang', key: 'rule-0072',
    clue: 'dots', min: 0, checks: ['fillCircles', 'fillBlack', 'fillWhite', 'fillDarkSquare', 'fillLightSquare'] },
  { pid: 'nuritwin', name: 'Nuritwin', genre: 'nuritwin', key: 'nuritwin',
    clue: 'total', min: 1, checks: ['fillTwice', 'fillTwins', 'fillBlack', 'fillDarkSquare'] },
];

export const coloringById = new Map(colorings.map(p => [p.pid, p]));
export const coloringChecks = Array.from(new Set(colorings.flatMap(p => p.checks)));

function schema({ pid, name, clue, min, max, checks }: Coloring): ConstraintSchema {
  const rooms = clue === 'total' || clue === 'sides';
  const dots = clue === 'dots';
  const vertex = clue === 'vertex';
  const edit: InputMode[] = dots ? ['circle-shade', 'circle-unshade', 'clear'] :
    vertex ? ['intersection-0', 'intersection-1', 'intersection-2', 'intersection-3', 'intersection-4'] : rooms ? ['auto', 'border', 'number', 'clear'] : ['auto', 'number', 'clear'];
  const problem: ConstraintRule[] = [];
  if (rooms) problem.push({
    id: pid + '.rooms', scope: 'problem', input: { rooms: 'grid' },
    title: 'constraint.fill.rooms.title', description: 'constraint.fill.rooms.description',
    targets: ['border'], toolPalette: ['border'],
  });
  problem.push({
    id: pid + '.clues', scope: 'problem', input: { fill: { clue, min, ...(max !== undefined && { max }) } },
    title: 'constraint.fill.' + clue + '.title', description: 'constraint.fill.' + clue + '.description',
    targets: [vertex ? 'vertex' : 'cell'], toolPalette: dots ? edit : ['number', 'clear'],
  });

  return {
    pid, name, nameKey: 'puzzle.' + pid,
    grid: 'square', gridStyle: 'normal', frameStyle: 'thick',
    ...(checks.includes('fillSeparate') && { noAdjacentShade: true }),
    ...(!dots && !vertex && { autoModeEdit: rooms ? 'border-number' : 'number' }),
    autoModePlay: 'cell',
    inputModes: { edit, play: ['auto', 'shade', 'unshade'] },
    problem,
    answer: [{
      id: pid + '.shade', scope: 'answer', title: 'constraint.cbanana.shadeCells.title',
      description: 'constraint.cbanana.shadeCells.description', targets: ['cell'],
      states: ['shade', 'unshade', 'none'], toolPalette: ['shade', 'unshade'],
    }],
    validation: checks.map(check => ({
      id: pid + '.' + check, scope: 'validation', defaultOn: true,
      title: 'constraint.fill.' + check + '.title', description: 'constraint.fill.' + check + '.description',
      targets: ['cell'], pzpr: { pid, checklist: [check], failcodes: [check] },
    })),
  };
}

export const coloringSchemas = colorings.map(schema);
