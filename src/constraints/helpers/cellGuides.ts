import { algorithm } from '../../algorithms/runtime.js';
import { cellGroupSlots } from './cellGroupSlots.js';

export type Guide = 'thermo' | 'path';
export const guideSizes = Object.freeze([6, 8, 10]);
export const guideColor = '#888888';

/** Coordinates here belong only to the row-major cell array of one
 * rectangular sample. Neither its order nor its slots are board IDs. */
export function guidePaths(kind: Guide, h: number, w: number, paths: unknown): number[][] {
  if (!Array.isArray(paths)) throw Error('Missing clue paths');
  const slots = Array.from(paths, path => {
    if (!Array.isArray(path)) throw Error('Invalid clue path');
    return Array.from(path, slot => {
      if (!Number.isSafeInteger(slot)) throw Error('Invalid clue path cell');
      return slot as number;
    });
  });
  if (!algorithm<boolean>({ guides: { kind, h, w, paths: slots } })) throw Error('Invalid clue path');
  return slots;
}

export function readGuideItems(kind: Guide, h: number, w: number, items: unknown[]) {
  const cells = items.map(item => {
    if (!item || typeof item !== 'object' || Object.keys(item).length !== 3 ||
        !('k' in item) || item.k !== kind || !('v' in item) || item.v !== 0 || !('c' in item))
      throw Error('Invalid clue path item');
    return item.c;
  });
  return guidePaths(kind, h, w, cells);
}

// Keep the rule-kit declaration independent of the editor's full type graph.
interface GuideStroke {
  id: string;
  type: string;
  layer: string;
  color: string;
  points: readonly string[];
  data?: unknown;
}

export function projectGuides(kind: Guide, rows: readonly (readonly string[])[], specials: Readonly<Record<string, GuideStroke>>, candidate?: string[]) {
  const paths = Object.entries(specials).map(([id, guide]) => {
    if (!guide || guide.id !== id || guide.type !== kind || guide.layer !== 'problem' ||
        guide.color !== guideColor || guide.data !== undefined || !Array.isArray(guide.points)) throw Error('Invalid clue guide');
    return guide.points;
  });
  if (candidate) paths.push(candidate);
  return guidePaths(kind, rows.length, rows[0]?.length, cellGroupSlots(rows, paths));
}
