// The kit names the pointed end. The SDK names the side touching the wood.
export const pencilTips = [
  { name: 'up', symbol: 'triangle-filled', item: 'pencilDown', token: 'g', angle: 0 },
  { name: 'down', symbol: 'triangle-down-filled', item: 'pencilUp', token: 'h', angle: 180 },
  { name: 'left', symbol: 'triangle-left-filled', item: 'pencilRight', token: 'i', angle: 270 },
  { name: 'right', symbol: 'triangle-right-filled', item: 'pencilLeft', token: 'j', angle: 90 },
] as const;

export function pencilExample(value: string | number) {
  const tip = pencilTips.find(t => t.name === value);
  if (tip) return { symbol: tip.symbol };
  if (typeof value === 'string' && /^length:(?:[1-9]\d{0,3}|0|\?)$/.test(value))
    return { number: value.slice(7) };
  throw Error('Invalid pencil clue');
}
