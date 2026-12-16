export const circleTool = 'tapa:circle';
export type CircleReading = 'circle-turns' | 'snake-cover';
export type CircleColor = 'white' | 'black';

export function isCircleReading(value: unknown): value is CircleReading {
  return value === 'circle-turns' || value === 'snake-cover';
}

export function circleColors(reading: CircleReading): CircleColor[] {
  return reading === 'circle-turns' ? ['white', 'black'] : ['white'];
}

// Circle color is a clue to the path, separate from a fixed shading value.
export function readCircle(value: unknown, reading: CircleReading | undefined) {
  return reading && circleColors(reading).find(color => value === 'circle:' + color);
}

export function circleMark(type: string, reading: CircleReading) {
  if (type === 'circle') return 'white';
  if (type === 'circle-filled' && reading === 'circle-turns') return 'black';
}

export function placeCircles(cells: (string | null)[], items: unknown[], reading: CircleReading) {
  const colors = circleColors(reading);
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') throw Error('Invalid circle');
    const { k, v, c } = raw as Record<string, unknown>;
    if (Object.keys(raw).length !== 3 || k !== 'circle' || (v !== 0 && v !== 1) || !colors[v] ||
        !Array.isArray(c) || c.length !== 1 || !Number.isInteger(c[0]) || cells[c[0]] !== null)
      throw Error('Invalid or overlapping circle');
    cells[c[0]] = 'circle:' + colors[v];
  }
}
