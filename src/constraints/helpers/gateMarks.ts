export const gateMarks = ['start', 'wall', 'horizontal', 'vertical'] as const;
export type GateMark = typeof gateMarks[number];

export function gateClue(value?: string | null) {
  if (!value || typeof value !== 'string') return;
  const [kind, digits, ...rest] = value.split('/');
  const mark = gateMarks.find(key => key === kind);
  if (!mark || rest.length) return;
  if (digits === undefined) return { mark };
  if (mark === 'start' || mark === 'wall' || !/^[1-9]\d*$/.test(digits) || Number(digits) > 4095) return;
  return { mark, order: Number(digits) };
}

export function markGate(value: string | null, mark: GateMark) {
  const n = gateClue(value)?.order;
  return n && (mark === 'vertical' || mark === 'horizontal') ? mark + '/' + n : mark;
}

export function eraseGateDigit(value: string) {
  const clue = gateClue(value);
  if (!clue?.order) return '';
  return clue.order < 10 ? clue.mark : value.slice(0, -1);
}
