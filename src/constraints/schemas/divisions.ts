import type { ConstraintSchema, DivisionClue, InputMode } from '../types';

export interface Division {
  pid: string;
  name: string;
  key: string;
  genre: string;
  clue: DivisionClue;
  checks: string[];
}

// Both the Five Cells and Pentominous collections include different sizes.
// Each local preset has its own selection key and solver-kit format.
export const divisions: readonly Division[] = [
  { pid: 'araf', name: 'Araf', genre: 'araf', key: 'rule-0095', clue: 'between',
    checks: ['divideBorders', 'divideBetween'] },
  { pid: 'fillmat', name: 'Fillmat', genre: 'fillmat', key: 'rule-0096', clue: 'mat',
    checks: ['divideBorders', 'divideMat', 'divideLength', 'divideTouch', 'divideCross'] },
  { pid: 'fivecells', name: 'Five Cells', genre: 'five-cells', key: 'rule-0051', clue: 'five',
    checks: ['divideBorders', 'divideFive', 'divideSides'] },
  { pid: 'fourcells', name: 'Four Cells', genre: 'five-cells', key: 'four-cells', clue: 'four',
    checks: ['divideBorders', 'divideFour', 'divideSides'] },
  { pid: 'heteromino', name: 'Heteromino', genre: 'heteromino', key: 'rule-0247', clue: 'hetero',
    checks: ['divideBorders', 'divideThree', 'divideHetero'] },
  { pid: 'squarejam', name: 'Square Jam', genre: 'square-jam', key: 'rule-0406', clue: 'square',
    checks: ['divideBorders', 'divideSquare', 'divideSideLength', 'divideCross'] },
  { pid: 'dbchoco', name: 'Double Choco', genre: 'double-choco', key: 'rule-0065', clue: 'chocolate',
    checks: ['divideBorders', 'divideHalves', 'divideTwins', 'divideHalfArea'] },
  { pid: 'sendai', name: 'Sendai-Miyagi', genre: 'sendai-miyagi', key: 'rule-0476', clue: 'cities',
    checks: ['divideBorders', 'divideProvince', 'divideCities', 'divideNeighbour'] },
  { pid: 'lapaz', name: 'La Paz', genre: 'la-paz', key: 'rule-0484', clue: 'domino',
    checks: ['divideBorders', 'divideWhiteClue', 'divideIsolated', 'divideDomino', 'divideBlackCount'] },
  { pid: 'narrowfence', name: 'Narrowfence', genre: 'narrowfence', key: 'narrowfence', clue: 'sign',
    checks: ['divideBorders', 'divideMark', 'divideNonRect', 'divideCongruent', 'divideBlock'] },
  { pid: 'nikoji', name: 'NIKOJI', genre: 'nikoji', key: 'rule-0135', clue: 'letter',
    checks: ['divideBorders', 'divideLetter'] },
  { pid: 'sashigane', name: 'Sashigane', genre: 'sashigane', key: 'rule-0040', clue: 'elbow',
    checks: ['divideBorders', 'divideElbow', 'divideCorner', 'divideArrow'] },
  { pid: 'compass', name: 'Compass', genre: 'compass', key: 'rule-0152', clue: 'compass',
    checks: ['divideBorders', 'divideCompass'] },
  { pid: 'tetrominous', name: 'Tetrominous', genre: 'pentominous', key: 'tetrominous', clue: 'tetra',
    checks: ['divideBorders', 'divideFour', 'divideTetromino', 'divideDistinct'] },
  { pid: 'pentominous', name: 'Pentominous', genre: 'pentominous', key: 'pentominous', clue: 'penta',
    checks: ['divideBorders', 'divideFive', 'dividePentomino', 'divideDistinct'] },
  { pid: 'lohkous', name: 'Lohkous', genre: 'lohkous', key: 'rule-0384', clue: 'lengths',
    checks: ['divideBorders', 'divideRuns'] },
];

export const divisionById = new Map(divisions.map(p => [p.pid, p]));
export const divisionChecks = Array.from(new Set(divisions.flatMap(p => p.checks)));
export const isPiece = (kind?: DivisionClue): kind is 'tetra' | 'penta' => kind === 'tetra' || kind === 'penta';
export const givenDividers = (kind?: DivisionClue) => isPiece(kind) || kind === 'cities';
export const hasHoles = (kind?: DivisionClue) => kind === 'four' || kind === 'five' || kind === 'hetero' || kind === 'sign' || isPiece(kind);

function schema({ pid, name, clue, checks }: Division): ConstraintSchema {
  const text = (key: string) => ({
    title: 'constraint.division.' + key + '.title', description: 'constraint.division.' + key + '.description',
  });
  const edit: InputMode[] = clue === 'hetero' ? [] : ['number'];
  if (hasHoles(clue)) edit.push('division-hole');
  if (givenDividers(clue)) edit.push('border');
  if (clue === 'chocolate') edit.push('division-gray');
  edit.push('clear');
  const play: InputMode[] = clue === 'domino' ? ['border', 'shade', 'clear'] : ['border', 'clear'];
  return {
    pid, name, nameKey: 'puzzle.' + pid, grid: 'square', gridStyle: 'normal', frameStyle: 'thick',
    inputModes: { edit, play },
    problem: [{ id: pid + '.clues', scope: 'problem', ...text(clue), input: { division: clue },
      targets: givenDividers(clue) ? ['cell', 'edge'] : ['cell'], toolPalette: edit }],
    answer: [{ id: pid + '.borders', scope: 'answer', ...text('borders'),
      targets: ['edge'], states: ['border', 'none'], toolPalette: ['border'] },
    ...(clue === 'domino' ? [{
      id: pid + '.black', scope: 'answer' as const, ...text('black'), input: { lockGivens: true },
      targets: ['cell' as const], states: ['shade', 'none'], toolPalette: ['shade' as const],
    }] : [])],
    validation: checks.map(check => ({
      id: pid + '.' + check, scope: 'validation', defaultOn: true, ...text(check), targets: ['region'],
      pzpr: { pid, checklist: [check], failcodes: [check] },
    })),
  };
}

export const divisionSchemas = divisions.map(schema);
