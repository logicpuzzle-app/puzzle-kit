import { algorithm } from '../../algorithms/runtime.js';
import type { RuleParameters } from './boardCounts';

export interface Piece {
  picture: string;
  code: string;
  area: number;
}

export function draftPiece(picture: string) {
  return algorithm<Piece[]>({ pieceBank: [picture] })?.[0];
}

/** Only the drawing dialog may trim blank margins. Files and SDK queries
 * must agree on exactly the list committed to this problem. */
export function shapeBank(params: RuleParameters | undefined) {
  if (params !== undefined && (!params || typeof params !== 'object' || Array.isArray(params) ||
      Object.keys(params).some(key => key !== 'shapeBank'))) return null;
  const bank = params === undefined || !Object.hasOwn(params,'shapeBank') ? [] : params.shapeBank;
  if (!Array.isArray(bank) || bank.some(p => typeof p !== 'string')) return null;
  const shapes = algorithm<Piece[]>({ pieceBank: bank });
  return shapes && shapes.length === bank.length && shapes.every((p,i) => p.picture === bank[i]) ? shapes : null;
}
