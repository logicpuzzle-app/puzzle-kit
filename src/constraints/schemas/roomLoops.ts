import type { ConstraintRule, ConstraintSchema, InputMode, RoomLoopClue } from '../types';

export interface RoomLoop {
  pid: string;
  name: string;
  genre: string;
  key: string;
  clue: RoomLoopClue;
  sdkKind: string;
  checks: string[];
}

export const roomLoops: readonly RoomLoop[] = [
  { pid: 'railpool', name: 'Rail Pool', genre: 'rail-pool', key: 'rail-pool', clue: 'rail', sdkKind: 'railpool',
    checks: ['roomLoopDegree', 'roomLoopSingle', 'roomLoopCover', 'railLengths'] },
  { pid: 'nanameguri', name: 'Nanameguri', genre: 'nanameguri', key: 'rule-0507', clue: 'diagonal', sdkKind: 'nanameguri',
    checks: ['roomLoopDegree', 'roomLoopSingle', 'diagonalTurn', 'diagonalRooms'] },
  { pid: 'country', name: 'Country Road', genre: 'country-road', key: 'rule-0052', clue: 'pass', sdkKind: 'country_road',
    checks: ['roomLoopDegree', 'roomLoopSingle', 'roomLoopOnce', 'roomLoopCount', 'roomLoopSide'] },
  { pid: 'detour', name: 'Detour', genre: 'detour', key: 'rule-0219', clue: 'turns', sdkKind: 'detour',
    checks: ['roomLoopDegree', 'roomLoopSingle', 'roomLoopCover', 'roomLoopTurns'] },
  { pid: 'doubleback', name: 'Double Back', genre: 'double-back', key: 'rule-0181', clue: 'unused', sdkKind: 'doubleback',
    checks: ['roomLoopDegree', 'roomLoopSingle', 'roomLoopCover', 'roomLoopTwice'] },
  { pid: 'moonsun', name: 'Moon or Sun', genre: 'moon-or-sun', key: 'rule-0044', clue: 'symbols', sdkKind: 'moonsun',
    checks: ['roomLoopDegree', 'roomLoopSingle', 'roomLoopOnce', 'roomLoopSymbols', 'roomLoopAlternate'] },
  { pid: 'nagenawa', name: 'Nagenawa', genre: 'nagenawa', key: 'rule-0092', clue: 'rectangles', sdkKind: 'nagenawa',
    checks: ['roomLoopRectangles', 'roomLoopCount'] },
  { pid: 'nothing', name: 'All or Nothing', genre: 'all-or-nothing', key: 'rule-0646', clue: 'all', sdkKind: 'nothing',
    checks: ['roomLoopDegree', 'roomLoopSingle', 'roomLoopAll', 'roomLoopApart'] },
  { pid: 'yajilin-regions', name: 'Yajilin (Regions)', genre: 'regional-yajilin', key: 'rule-0064', clue: 'shaded', sdkKind: 'yajilin_regions',
    checks: ['roomLoopDegree', 'roomLoopSingle', 'roomLoopShade', 'roomLoopCover', 'roomLoopBlack'] },
];

export const roomLoopById = new Map(roomLoops.map(p => [p.pid, p]));
export const roomLoopChecks = Array.from(new Set(roomLoops.flatMap(p => p.checks)));
export const hasRoomCount = (kind?: RoomLoopClue) =>
  kind === 'pass' || kind === 'turns' || kind === 'rectangles' || kind === 'shaded';

function schema({ pid, name, checks, clue }: RoomLoop): ConstraintSchema {
  const text = (key: string) => ({
    title: 'constraint.roomLoop.' + key + '.title', description: 'constraint.roomLoop.' + key + '.description',
  });
  const markers: InputMode[] = clue === 'rail' ? ['number', 'division-hole'] : clue === 'diagonal' ? ['diagonal-backslash', 'diagonal-slash'] : clue === 'unused' ? ['empty'] : clue === 'symbols'
    ? ['circle-unshade', 'circle-shade'] : hasRoomCount(clue) ? ['number'] : [];
  const play: InputMode[] = clue === 'shaded' ? ['line', 'shade', 'unshade'] : ['line'];
  const problem: ConstraintRule[] = [{
    id: pid + '.rooms', scope: 'problem', ...text(clue === 'diagonal' ? 'boundaries' : 'rooms'), input: { rooms: 'grid', roomLoop: clue },
    targets: ['border'], toolPalette: ['border'],
  }];
  if (markers.length) problem.push({
    id: pid + '.marks', scope: 'problem', ...text(clue), targets: ['cell'], toolPalette: markers,
    ...(clue === 'unused' && { input: { shading: 'unused' } }),
  });
  return {
    pid, name, nameKey: 'puzzle.' + pid, grid: 'square', gridStyle: 'normal', frameStyle: 'thick',
    lineTarget: 'cell', noAdjacentShade: clue === 'shaded',
    inputModes: { edit: ['border', ...markers, 'clear'], play: [...play, 'clear'] }, problem,
    answer: [{ id: pid + '.loop', scope: 'answer', ...text(clue === 'shaded' ? 'whiteLoop' :
      clue === 'rectangles' ? 'boxes' : 'loop'), targets: ['edge', 'cell'], toolPalette: play }],
    validation: checks.map(check => ({
      id: pid + '.' + check, scope: 'validation', defaultOn: true, ...text(check), targets: ['cell'],
      pzpr: { pid, checklist: [check], failcodes: [check] },
    })),
  };
}

export const roomLoopSchemas = roomLoops.map(schema);
