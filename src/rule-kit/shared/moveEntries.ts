import type { LineElement } from '../../types';
import { generateId } from '../../utils/idGenerator.js';
import { pair } from '../../utils/endpointPairs.js';
import type { InputProfile } from './profile';
import type { Target, TargetTable } from './targets';

/** A stroke between two centers or vertices can have no grid edge. Both marks
 * and exclusions retain their endpoints, including two crossing diagonals. */
export function moveEntry(target: Target, value: number, mode: InputProfile['lineMode']): LineElement {
  if (target.kind === 'edge' || target.peer === undefined) throw Error('Missing move endpoints');
  const line: LineElement = {
    id: generateId('l'), from: target.id, to: target.peer, fromType: target.kind, toType: target.kind,
    lineTarget: target.kind === 'cell' ? 'cell' : 'edge', layer: 'answer', style: 'solid', thickness: 'normal', color: '#1155aa',
  };
  if (value === 0) line.ruleExcluded = true;
  else if (mode === 'color') {
    line.ruleColor = value === 1 ? 'red' : 'green';
    line.color = value === 1 ? '#ba2836' : '#187447';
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
      line.isFree || line.style !== 'solid' || (ruleExcluded !== undefined && ruleExcluded !== true))
    throw Error('Invalid move endpoints');
  const slot = table.pairs?.get(pair(from, to));
  if (slot === undefined) throw Error('Unavailable move');
  const colored = !ruleExcluded && mode === 'color';
  const arrow = !ruleExcluded && mode === 'directed';
  if ((colored ? ruleColor !== 'red' && ruleColor !== 'green' : ruleColor !== undefined) ||
      (arrow ? directed !== 'midpoint' || (arrowDirection !== 'forward' && arrowDirection !== 'backward') :
        directed !== undefined || arrowDirection !== undefined))
    throw Error('Invalid move marks');
  // The provider stores directions relative to its own endpoint order.
  const reverse = arrow && ((from === table.items[slot].id) === (arrowDirection === 'backward'));
  return { slot, value: ruleExcluded ? 0 : reverse || ruleColor === 'green' ? 2 : 1 };
}
