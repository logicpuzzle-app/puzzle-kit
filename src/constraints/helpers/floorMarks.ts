export const stops = ['start','finish'] as const;
export const lifts = ['lift','lift-up','lift-down'] as const;
type Stop = typeof stops[number];

export function stopClue(value: string | undefined | null) {
  const m = value && /^(start|finish)(?:\/([1-9]\d{0,3}))?$/.exec(value);
  if (m && (!m[2] || Number(m[2]) <= 4094)) return { stop: m[1] as Stop, floor: m[2] || '' };
}

export function toggleStop(value: string | undefined | null, next: Stop) {
  const mark = stopClue(value);
  const floor = mark?.floor ?? (value && /^[1-9]\d*$/.test(value) ? value : '');
  return mark?.stop === next ? floor : next + (floor ? '/' + floor : '');
}

// Erasing the last digit keeps the start or finish on that cell.
export function eraseFloor(value: string) {
  const mark = stopClue(value);
  if (!mark) return /^[1-9]\d*$/.test(value) ? value.slice(0,-1) : '';
  return mark.floor.length > 1 ? value.slice(0,-1) : mark.floor ? mark.stop : '';
}
