import type { TerrainKind } from '../types.js';
import type { NumberSpec } from './numberSpec.js';

export const terrainColors = {
  ice: '#C0E0FF',
  energy: '#F9F9D0',
  fire: '#FFE0E0',
  forest: '#E0FFE0',
  tint: '#E0D0FF',
  water: '#D0E0FF',
} as const;

export type TerrainBrush = keyof typeof terrainColors;

const brushes = new Map<TerrainKind, TerrainBrush>([
  ['barns', 'ice'], ['icewalk', 'ice'], ['energywalk', 'energy'],
  ['firewalk', 'fire'], ['forestwalk', 'forest'], ['morningwalk', 'tint'], ['waterwalk', 'water'],
]);

export function terrainFill(value: unknown) {
  if (typeof value === 'string' && Object.hasOwn(terrainColors, value)) return terrainColors[value as TerrainBrush];
}

export function colorForTerrain(kind: TerrainKind) {
  return terrainFill(brushes.get(kind));
}

export function terrainNumbers(kind?: TerrainKind): NumberSpec | undefined {
  if (kind === 'koburin') return { min: 0, max: 4, marks: ['?'] };
  if (kind === 'reflect') return { min: 1, marks: [], clueFrame: 'reflect', limit: 'cornerSpan' };
  if (kind === 'geradeweg') return { min: 0, marks: ['?'], clueFrame: 'circle' };
  if (kind && kind !== 'barns' && brushes.has(kind)) return { min: 1, marks: ['?'], clueFrame: 'corner' };
}
