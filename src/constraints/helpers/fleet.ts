// Names describe the exposed end in the SDK. The pack names the
// opposite side, where the rest of the ship continues.
export const shipParts = [
  { mode: 'ship-water', symbol: 'water', sample: 'water', code: 0 },
  { mode: 'ship-any', symbol: 'ship_hull', sample: 'hull', code: -1 },
  { mode: 'ship-single', symbol: 'ship_single', sample: 'single', code: 6 },
  { mode: 'ship-middle', symbol: 'ship_middle_h', sample: 'center-hull', code: 5 },
  { mode: 'ship-top', symbol: 'ship_top', sample: 'pipe-d', code: 1 },
  { mode: 'ship-bottom', symbol: 'ship_bottom', sample: 'pipe-u', code: 2 },
  { mode: 'ship-left', symbol: 'ship_left', sample: 'pipe-r', code: 3 },
  { mode: 'ship-right', symbol: 'ship_right', sample: 'pipe-l', code: 4 },
  { mode: 'ship-nw', symbol: 'ship_tl', sample: 'pipe-rd', code: 7 },
  { mode: 'ship-ne', symbol: 'ship_tr', sample: 'pipe-dl', code: 8 },
  { mode: 'ship-sw', symbol: 'ship_bl', sample: 'pipe-ur', code: 9 },
  { mode: 'ship-se', symbol: 'ship_br', sample: 'pipe-ul', code: 10 },
] as const;
export type ShipMode = typeof shipParts[number]['mode'];
export const shipPart = (symbol: string) => shipParts.find(part => part.symbol === symbol);
export const shipExample = (v: string | number) => shipParts.find(part => part.sample === v);
