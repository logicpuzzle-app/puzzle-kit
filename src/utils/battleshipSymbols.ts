export const BATTLESHIP_SYMBOLS = [
  'ship_single', 'ship_middle_h', 'ship_left', 'ship_top',
  'ship_right', 'ship_bottom', 'water', 'ship_dot',
] as const;
// Keep the Penpa index table above independent of Puzzle Kit's extra parts.
const extraParts = ['ship_middle_v', 'ship_hull', 'ship_tl', 'ship_tr', 'ship_bl', 'ship_br'] as const;
export type BattleshipSymbolType = typeof BATTLESHIP_SYMBOLS[number] | typeof extraParts[number];

export function isBattleshipSymbol(type: string): type is BattleshipSymbolType {
  return (extraParts as readonly string[]).includes(type) || (BATTLESHIP_SYMBOLS as readonly string[]).includes(type);
}
