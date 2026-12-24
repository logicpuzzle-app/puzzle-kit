export const circleTool = 'tapa:circle';
export type CircleReading = 'circle-turns' | 'snake-cover';
export type CircleColor = 'white' | 'black';

export function isCircleReading(value: unknown): value is CircleReading {
  return value === 'circle-turns' || value === 'snake-cover';
}

export function circleColors(reading: CircleReading): CircleColor[] {
  return reading === 'circle-turns' ? ['white', 'black'] : ['white'];
}
