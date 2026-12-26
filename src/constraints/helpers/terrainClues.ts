import type { TerrainKind } from '../types.js';
import type { NumberSpec } from './numberSpec.js';

export const iceColor = '#C0E0FF';
export const energyColor = '#F9F9D0';

export function terrainNumbers(kind?: TerrainKind): NumberSpec | undefined {
  if (kind === 'koburin') return { min: 0, max: 4, marks: ['?'] };
  if (kind === 'geradeweg') return { min: 0, marks: ['?'], clueFrame: 'circle' };
  if (kind === 'icewalk' || kind === 'energywalk') return { min: 1, marks: ['?'], clueFrame: 'corner' };
}
