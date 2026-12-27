import type { ConstraintSchema, InputMode } from '../types';

export const arrowPuzzles = [
  { pid: 'yajisoko', name: 'Yajisan-Sokoban', genre: 'yajisan-sokoban', key: 'rule-0490',
    checks: ['boxPath', 'boxStraight', 'boxForbidden', 'boxCover', 'boxCount'] },
  { pid: 'castle', name: 'Castle Wall', genre: 'castle-wall', key: 'rule-0119',
    checks: ['castleDegree','castleLoop','castleWall','castleArrow','castleSide','castleCount'] },
  { pid: 'firefly', name: 'Firefly', genre: 'hotaru-beam', key: 'rule-0081',
    checks: ['beamDegree', 'beamDirection', 'beamSource', 'beamTurns', 'beamConnected'] },
  { pid: 'hebiichigo', name: 'Hebi-Ichigo', genre: 'hebi-ichigo', key: 'rule-0025',
    checks: ['snakeNumber', 'snakeGroup', 'snakeOrder', 'snakeSight', 'snakeHead'] },
] as const;

export type ArrowPuzzle = typeof arrowPuzzles[number]['pid'];
export function isArrowPuzzle(pid: unknown): pid is ArrowPuzzle {
  return pid === 'yajisoko' || pid === 'castle' || pid === 'firefly' || pid === 'hebiichigo';
}

export const arrowSchemas = arrowPuzzles.map<ConstraintSchema>(({pid, name, checks}) => {
  const beam = pid !== 'hebiichigo';
  const play: InputMode[] = beam ? ['line', 'peke'] : ['number'];
  const text = (key: string) => ({
    title: 'constraint.arrows.' + key + '.title', description: 'constraint.arrows.' + key + '.description',
  });
  return {
    pid, name, nameKey: 'puzzle.' + pid, grid: 'square', gridStyle: 'normal', frameStyle: 'thick',
    autoModeEdit: 'direc', ...(beam && { lineTarget: 'cell' as const }),
    inputModes: { edit: ['auto', 'direc', 'number', 'clear'], play: [...play, 'clear'] },
    problem: [{ id: pid + '.clues', scope: 'problem', ...text(pid), targets: ['cell'],
      toolPalette: ['direc','number'] }],
    answer: [{ id: pid + '.answer', scope: 'answer', ...text(pid + 'Play'),
      targets: beam ? ['edge'] : ['cell'], toolPalette: play,
      ...(!beam && { input: { numbers: { min: 1, max: 5 }, lockGivens: true } }),
    }],
    validation: checks.map(check => ({
      id: pid + '.' + check, scope: 'validation', defaultOn: true, ...text(check),
      targets: ['cell'], pzpr: { pid, checklist: [check], failcodes: [check] },
    })),
  };
});
