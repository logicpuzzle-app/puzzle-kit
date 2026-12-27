import { shipParts } from '../helpers/fleet.js';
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
  { pid: 'battleship', name: 'Battleship', genre: 'battleship', key: 'rule-0165', clue: 'fleet', min: 0,
    checks: ['bankSet', 'shipPart', 'shipCorner', 'bankMatch', 'fillLineCount'] },
  { pid: 'statuepark', name: 'Statue Park', genre: 'statue-park', key: 'rule-0121', clue: 'park', min: 0,
    checks: ['bankSet', 'bankMatch', 'parkWhite'] },
  { pid: 'evolmino', name: 'Evolmino', genre: 'evolmino', key: 'evolmino', clue: 'growth', min: 0,
    checks: ['growthTouch', 'growthCount', 'growthStep'] },
  { pid: 'kurarin', name: 'Kurarin', genre: 'kurarin', key: 'kurarin',
    clue: 'loopMajority', min: 0, checks: ['fillChainTone', 'fillLoopDegree', 'fillLoopSingle'] },
  { pid: 'sansaroad', name: 'Sansa Road', genre: 'sansa-road', key: 'sansa-road',
    clue: 'roadMajority', min: 0, checks: ['fillChainTone', 'fillRoadDegree', 'fillRoadJoin', 'fillLightSquare'] },
  { pid: 'nothree', name: 'No Three', genre: 'no-three', key: 'rule-0176',
    clue: 'contact', min: 0, checks: ['fillSome', 'fillSeparate', 'fillWhite', 'fillOneDot', 'fillNoThree'] },
  { pid: 'tetrochaink', name: 'Tetrochain K', genre: 'tetro-chain-k', key: 'tetro-chain-k',
    clue: 'majority', min: 0, checks: ['fillSome', 'fillFour', 'fillCornerNetwork', 'fillDifferentTouch', 'fillChainTone'] },
  { pid: 'tetrochain', name: 'Tetrochain Y', genre: 'tetro-chain-y', key: 'rule-0504',
    clue: 'arrowWhite', min: 0, max: 255, checks: ['fillSome', 'fillFour', 'fillCornerNetwork', 'fillDifferentTouch', 'fillArrowWhite'] },
  { pid: 'shugaku', name: 'School Trip', genre: 'school-trip', key: 'rule-0058', clue: 'pillars', min: 0, max: 4,
    checks: ['bedCover','bedDirection','bedCount','bedAccess','bedPassage','bedSquare'] },
  { pid: 'nurimaze', name: 'Nurimaze', genre: 'nuri-maze', key: 'rule-0016',
    clue: 'maze', min: 0, checks: ['fillGiveWhite', 'fillRoomColor', 'fillDarkSquare', 'fillLightSquare', 'fillWhite', 'fillTree', 'fillMaze'] },
  { pid: 'guidearrow', name: 'Guide Arrow', genre: 'guide-arrow', key: 'rule-0526',
    clue: 'guide', min: 0, checks: ['fillWhite', 'fillSeparate', 'fillTree', 'fillGuide'] },
  { pid: 'yajikazu', name: 'Yajisan Kazusan', genre: 'yajisan-kazusan', key: 'rule-0035',
    clue: 'arrowShade', min: 0, max: 255, checks: ['fillSome', 'fillSeparate', 'fillWhite', 'fillArrowShade'] },
  { pid: 'starbattle', name: 'Star Battle', genre: 'star-battle', key: 'rule-0067',
    clue: 'stars', min: 0, checks: ['fillLineQuota', 'fillRoomQuota', 'fillApart'] },
  { pid: 'isowatari', name: 'Isowatari', genre: 'isowatari', key: 'isowatari',
    clue: 'shoals', min: 0, checks: ['fillCircles', 'fillFixedArea', 'fillWhite', 'fillLightSquare'] },
  { pid: 'aquarium', name: 'Aquarium', genre: 'aquarium', key: 'rule-0139',
    clue: 'water', min: 0, checks: ['fillSome', 'fillLineCount', 'fillWater'] },
  { pid: 'snake', name: 'Snake', genre: 'snake', key: 'rule-0142',
    clue: 'snake', min: 0, checks: ['fillBlack', 'fillSnake', 'fillLineCount'] },
  { pid: 'cts', name: 'Cross the Streams', genre: 'cross-the-streams', key: 'rule-0479',
    clue: 'streams', min: 0, checks: ['fillSome', 'fillBlack', 'fillDarkSquare', 'fillStreams'] },
  { pid: 'coral', name: 'Coral', genre: 'coral', key: 'coral',
    clue: 'coral', min: 0, checks: ['fillSome', 'fillBlack', 'fillDarkSquare', 'fillWhiteEdge', 'fillLooseRuns'] },
  { pid: 'tents', name: 'Tents', genre: 'tents', key: 'rule-0168',
    clue: 'camps', min: 0, checks: ['fillApart', 'fillCamps', 'fillLineCount'] },
  { pid: 'tasquare', name: 'Tasquare', genre: 'tasquare', key: 'rule-0029',
    clue: 'positive', min: 0, checks: ['fillGiveWhite', 'fillBlackSquares', 'fillTouch', 'fillPositiveTouch', 'fillWhite'] },
  { pid: 'chainedb', name: 'Chained Block', genre: 'chained-block', key: 'rule-0377',
    clue: 'island', min: 1, checks: ['fillDarkArea', 'fillDistinctChain'] },
  { pid: 'bramble', name: 'Bramble', genre: 'bramble', key: 'bramble',
    clue: 'total', min: 0, checks: ['fillTotal', 'fillShort', 'fillNoContact', 'fillSingles', 'fillCornerNetwork', 'fillWhiteEdge'] },
  { pid: 'smullyan', name: 'Smullyanic Dynasty', genre: 'smullyanic-dynasty', key: 'smullyanic-dynasty',
    clue: 'free', min: 0, max: 5, checks: ['fillSome', 'fillTruth', 'fillSeparate', 'fillWhite'] },
  { pid: 'disco', name: 'Disconnection', genre: 'disconnection', key: 'rule-0821',
    clue: 'bareRooms', min: 0, max: 0, checks: ['fillTwoPieces', 'fillBlack', 'fillDarkSquare'] },
  { pid: 'invlitso', name: 'Inverse LITSO', genre: 'inverse-litso', key: 'inverse-litso',
    clue: 'bareRooms', min: 0, max: 0, checks: ['fillFourWhite', 'fillDifferentWhite', 'fillBlack', 'fillDarkSquare'] },
  { pid: 'tilecity', name: 'Tile City', genre: 'tile-city', key: 'rule-0386',
    clue: 'tiles', min: 1, max: 9, checks: ['fillGiveWhite', 'fillRoomColor', 'fillDarkSquare', 'fillRoomSeries', 'fillCityLabels'] },
  { pid: 'dominion', name: 'Dominion', genre: 'dominion', key: 'rule-0412',
    clue: 'letters', min: 1, max: 26, checks: ['fillGiveWhite', 'fillPairs', 'fillLetters'] },
  { pid: 'lightshadow', name: 'Light and Shadow', genre: 'light-and-shadow', key: 'rule-0150',
    clue: 'dual', min: 1, checks: ['fillArea', 'fillDarkArea'] },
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

export const hasFillRooms = (clue: FillClue) =>
  clue === 'maze' || clue === 'total' || clue === 'sides' || clue === 'tiles' || clue === 'bareRooms' || clue === 'stars' || clue === 'water';

export const fillPlacement = (clue?: FillClue) =>
  clue === 'growth' ? 'growth-square' : clue === 'stars' ? 'star' : clue === 'camps' ? 'tent' : clue === 'water' ? 'water' : undefined;
export const fillQuota = (clue?: FillClue) => clue === 'stars' || clue === 'shoals';
export const circleFill = (clue?: FillClue) => clue === 'park' || clue === 'dots' || clue === 'shoals' || clue === 'snake';
export const symbolFill = (clue?: FillClue) => clue === 'fleet' || circleFill(clue) || clue === 'camps' || clue === 'maze';
export const fillOutside = (clue?: FillClue) => clue === 'streams' ? 'stream-runs' as const :
  clue === 'coral' ? 'outside-runs' as const :
  clue === 'fleet' || clue === 'snake' || clue === 'water' || clue === 'camps' ? 'line-count' as const : undefined;
export const contactClue = (clue?: FillClue) => clue === 'contact' || clue === 'majority' ||
  clue === 'loopMajority' || clue === 'roadMajority';
export const countedArrow = (clue?: FillClue) => clue === 'arrowWhite' || clue === 'arrowShade';
export const numberFill = (clue: FillClue) => !symbolFill(clue) && !fillOutside(clue) &&
  !contactClue(clue) && clue !== 'growth' && clue !== 'guide' && clue !== 'vertex' && clue !== 'bareRooms' && !fillQuota(clue);

export const fillGivenWhite = (clue?: FillClue) =>
  clue === 'pillars' || clue === 'arrowWhite' || clue === 'white' || clue === 'circle' || clue === 'positive' || clue === 'tiles' || clue === 'letters';

function schema({ pid, name, clue, min, max, checks }: Coloring): ConstraintSchema {
  const draw = clue === 'pillars' || clue === 'loopMajority';
  const rooms = hasFillRooms(clue);
  const onlyBorders = rooms && !numberFill(clue) && clue !== 'maze';
  const outside = fillOutside(clue);
  const dots = circleFill(clue);
  const vertex = clue === 'vertex';
  const edit: InputMode[] = clue === 'fleet' ? [...shipParts.map(p => p.mode), 'clear'] :
    clue === 'growth' ? ['growth-arrow', 'growth-square', 'growth-block', 'clear'] :
    clue === 'contact' ? ['point-circle', 'clear'] :
    clue === 'roadMajority' ? ['road-triangle', 'point-black', 'point-gray', 'point-white', 'clear'] :
    clue === 'majority' || clue === 'loopMajority' ? ['point-black', 'point-gray', 'point-white', 'clear'] :
    clue === 'maze' ? ['border', 'maze-start', 'maze-goal', 'maze-circle', 'maze-triangle', 'maze-both', 'clear'] :
    clue === 'guide' ? ['guide-star', 'guide-up', 'guide-down', 'guide-left', 'guide-right', 'guide-question', 'clear'] :
    countedArrow(clue) ? ['auto', 'direc', 'number', 'clear'] :
    clue === 'coral' || clue === 'streams' ? ['clear'] : clue === 'camps' ? ['tree-clue', 'clear'] :
    onlyBorders ? ['border', 'clear'] : dots ? ['circle-shade', 'circle-unshade', 'clear'] :
    vertex ? ['intersection-0', 'intersection-1', 'intersection-2', 'intersection-3', 'intersection-4'] : rooms ? ['auto', 'border', 'number', 'clear'] : ['auto', 'number', 'clear'];
  const problem: ConstraintRule[] = [];
  if (rooms && !onlyBorders) problem.push({
    id: pid + '.rooms', scope: 'problem', input: { rooms: 'grid' },
    title: 'constraint.fill.rooms.title', description: 'constraint.fill.rooms.description',
    targets: ['border'], toolPalette: ['border'],
  });
  problem.push({
    id: pid + '.clues', scope: 'problem', input: { ...(onlyBorders && { rooms: 'grid' }), ...(outside && { outside }), fill: { clue, min, ...(max !== undefined && { max }) } },
    title: 'constraint.fill.' + clue + '.title', description: 'constraint.fill.' + clue + '.description',
    targets: clue === 'growth' ? ['cell','edge'] : contactClue(clue) ? ['cell', 'edge', 'vertex'] : [onlyBorders ? 'border' : vertex ? 'vertex' : 'cell'],
    toolPalette: clue === 'maze' ? edit.filter(mode => mode !== 'border') :
      countedArrow(clue) ? ['direc', 'number', 'clear'] : !numberFill(clue) && !vertex ? edit : ['number', 'clear'],
  });

  return {
    pid, name, nameKey: 'puzzle.' + pid,
    grid: 'square', gridStyle: 'normal', frameStyle: 'thick',
    ...(checks.includes('fillSeparate') && { noAdjacentShade: true }),
    ...(numberFill(clue) && { autoModeEdit: countedArrow(clue) ? 'direc' : rooms ? 'border-number' : 'number' }),
    ...(draw ? { lineTarget: 'cell' as const } : { autoModePlay: 'cell' as const }),
    inputModes: { edit, play: draw ? ['line', 'shade', 'clear'] : ['auto', 'shade', 'unshade'] },
    problem,
    answer: clue === 'growth' ? [{
      id: pid + '.shape', scope: 'answer', title: 'constraint.fill.growthPlace.title',
      description: 'constraint.fill.growthPlace.description', targets: ['cell'],
      states: ['shade', 'unshade', 'none'], toolPalette: ['shade', 'unshade'],
    }] : clue === 'loopMajority' ? [{
      id: pid + '.loop', scope: 'answer', title: 'constraint.fill.loopDraw.title',
      description: 'constraint.fill.loopDraw.description', targets: ['cell', 'edge'], toolPalette: ['line', 'shade'],
    }] : clue === 'pillars' ? [{
      id: pid + '.beds', scope: 'answer', title: 'constraint.fill.futons.title',
      description: 'constraint.fill.futons.description', targets: ['cell','edge'], toolPalette: ['line','shade'],
    }] : [{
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
