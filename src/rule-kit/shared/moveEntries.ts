import type { LineElement } from '../../types';
import { generateId } from '../../utils/idGenerator.js';
import { pair } from '../../utils/endpointPairs.js';
import type { InputProfile } from './profile';
import type { Target, TargetTable } from './targets';

// Puzzle-specific colors are stored as colors, never as an index in the current toolbar.
const colorNames = {
  color: ['red', 'green'], bouba: ['green', 'red'], rgb: ['red', 'green', 'blue'],
} as const;
const ink = { red: '#ba2836', green: '#187447', blue: '#1155aa' };
type Color = keyof typeof ink;
export function moveColor(mode: InputProfile['lineMode'], value: number) {
  return mode === 'color' || mode === 'bouba' || mode === 'rgb' ? colorNames[mode][value - 1] : undefined;
}

/** A stroke between two centers or vertices can have no grid edge. Both marks
 * and exclusions retain their endpoints, including two crossing diagonals. */
export function moveEntry(target: Target, value: number, mode: InputProfile['lineMode']): LineElement {
  if (target.kind === 'edge' || target.peer === undefined) throw Error('Missing move endpoints');
  const line: LineElement = {
    id: generateId('l'), from: target.id, to: target.peer, fromType: target.kind, toType: target.kind,
    lineTarget: target.kind === 'cell' ? 'cell' : 'edge', layer: 'answer', style: 'solid', thickness: 'normal', color: '#1155aa',
  };
  if (value === 0) line.ruleExcluded = true;
  else if (mode === 'color' || mode === 'bouba' || mode === 'rgb') {
    const color = moveColor(mode, value);
    if (!color) throw Error('Invalid line color');
    line.ruleColor = color;
    line.color = ink[color];
  } else if (mode === 'directed') {
    line.directed = 'midpoint';
    line.arrowDirection = value === 2 ? 'backward' : 'forward';
  }
  return line;
}

export function readMove(table: TargetTable, line: LineElement, mode: InputProfile['lineMode']) {
  const { from, to, ruleExcluded, ruleColor, directed, arrowDirection } = line;
  const kind = table.pairKind;
  if (!kind || typeof from !== 'string' || typeof to !== 'string' || line.fromType !== kind || line.toType !== kind ||
      line.lineTarget !== (kind === 'cell' ? 'cell' : 'edge') || line.edgeId !== undefined || line.boundaryClue !== undefined ||
      line.ruleSide !== undefined ||
      line.isFree || line.style !== 'solid' || (ruleExcluded !== undefined && ruleExcluded !== true))
    throw Error('Invalid move endpoints');
  const slot = table.pairs?.get(pair(from, to));
  if (slot === undefined) throw Error('Unavailable move');
  const colors: readonly Color[] | undefined = !ruleExcluded &&
    (mode === 'color' || mode === 'bouba' || mode === 'rgb') ? colorNames[mode] : undefined;
  const colorIndex = colors?.findIndex(name => name === ruleColor);
  const arrow = !ruleExcluded && mode === 'directed';
  if ((colorIndex !== undefined ? colorIndex < 0 : ruleColor !== undefined) ||
      (arrow ? directed !== 'midpoint' || (arrowDirection !== 'forward' && arrowDirection !== 'backward') :
        directed !== undefined || arrowDirection !== undefined))
    throw Error('Invalid move marks');
  // The provider stores directions relative to its own endpoint order.
  const reverse = arrow && ((from === table.items[slot].id) === (arrowDirection === 'backward'));
  return { slot, value: ruleExcluded ? 0 : colorIndex !== undefined ? colorIndex + 1 : reverse ? 2 : 1 };
}
