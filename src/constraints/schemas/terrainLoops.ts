import type { ConstraintSchema, InputMode, TerrainKind } from '../types';

export interface TerrainLoop {
  pid: TerrainKind;
  name: string;
  genre: string;
  key: string;
  tools: InputMode[];
  checks: string[];
}

export const terrainLoops: readonly TerrainLoop[] = [
  { pid: 'barns', name: 'Barns', genre: 'barns', key: 'rule-0122', tools: ['ice', 'border'],
    checks: ['terrainCycle', 'terrainIce', 'terrainCover', 'terrainWalls'] },
  { pid: 'energywalk', name: 'Energy Walk', genre: 'energy-walk', key: 'energy-walk', tools: ['energy', 'number'],
    checks: ['terrainNetwork', 'terrainReturn', 'terrainVisit', 'terrainLength'] },
  { pid: 'firewalk', name: 'Firewalk', genre: 'fire-walk', key: 'fire-walk', tools: ['fire', 'number'],
    checks: ['terrainCycle', 'terrainFire', 'terrainVisit', 'terrainLength'] },
  { pid: 'forestwalk', name: 'Forest Walk', genre: 'forest-walk', key: 'forest-walk', tools: ['forest', 'number'],
    checks: ['terrainForest', 'terrainVisit', 'terrainLength'] },
  { pid: 'morningwalk', name: 'Morning Walk', genre: 'morning-walk', key: 'morning-walk', tools: ['tint', 'number'],
    checks: ['terrainCycle', 'terrainChange', 'terrainVisit', 'terrainLength'] },
  { pid: 'waterwalk', name: 'Water Walk', genre: 'water-walk', key: 'water-walk', tools: ['water', 'number'],
    checks: ['terrainCycle', 'terrainWater', 'terrainVisit', 'terrainLength'] },
  { pid: 'reflect', name: 'Reflect Link', genre: 'reflect-link', key: 'rule-0089', tools: ['number'],
    checks: ['terrainCycle', 'reflectCross', 'reflectTurn', 'reflectLength'] },
  { pid: 'geradeweg', name: 'Geradeweg', genre: 'geradeweg', key: 'rule-0130', tools: ['number'],
    checks: ['terrainCycle', 'terrainVisit', 'terrainMeasure'] },
  { pid: 'icewalk', name: 'Ice Walk', genre: 'ice-walk', key: 'rule-0173', tools: ['ice', 'number'],
    checks: ['terrainCycle', 'terrainIce', 'terrainVisit', 'terrainLength'] },
  { pid: 'koburin', name: 'Koburin', genre: 'koburin', key: 'rule-0488', tools: ['number'],
    checks: ['terrainCycle', 'terrainBlack', 'terrainCover', 'terrainAdjacent'] },
  { pid: 'ringring', name: 'Ring-Ring', genre: 'ring-ring', key: 'rule-0097', tools: ['empty'],
    checks: ['terrainBoxes', 'terrainCover'] },
];

export const terrainById = new Map<string, TerrainLoop>(terrainLoops.map(p => [p.pid, p]));
export const terrainChecks = Array.from(new Set(terrainLoops.flatMap(p => p.checks)));

function schema({ pid, name, tools, checks }: TerrainLoop): ConstraintSchema {
  const text = (key: string) => ({
    title: 'constraint.terrain.' + key + '.title', description: 'constraint.terrain.' + key + '.description',
  });
  const play: InputMode[] = pid === 'koburin' ? ['line', 'shade', 'unshade'] : ['line'];
  if (pid === 'reflect') play.push('peke');
  return {
    pid, name, nameKey: 'puzzle.' + pid, grid: 'square', gridStyle: 'normal', frameStyle: 'thick',
    lineTarget: 'cell', noAdjacentShade: pid === 'koburin',
    inputModes: { edit: [...tools, 'clear'], play: [...play, 'clear'] },
    problem: [{
      id: pid + '.clues', scope: 'problem', ...text(pid),
      input: { terrain: pid, ...(pid === 'ringring' && { shading: 'unused' as const }) },
      targets: pid === 'barns' ? ['cell', 'border'] : ['cell'], toolPalette: tools,
    }],
    answer: [{ id: pid + '.lines', scope: 'answer', ...text(pid + 'Play'),
      targets: ['edge', 'cell'], toolPalette: play }],
    validation: checks.map(check => ({
      id: pid + '.' + check, scope: 'validation', defaultOn: true, ...text(check), targets: ['cell'],
      pzpr: { pid, checklist: [check], failcodes: [check] },
    })),
  };
}
export const terrainSchemas = terrainLoops.map(schema);
