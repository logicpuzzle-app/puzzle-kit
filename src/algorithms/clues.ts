import { algorithm } from './runtime.js';

type Reading =
  | { sums: { values: number[]; unit: number } }
  | { shades: number[] }
  | { circles: number[] }
  | { groups: { values: number[]; capacity: number } }
  | { hundredths: number[] }
  | { sumRuns: { values: number[]; length: number } }
  | { whiteSums: { values: number[]; length: number } }
  | { roman: string }
  | { powers: number[] }
  | { colors: number[] };

export function fitsReading(reading: Reading) {
  return algorithm<boolean>({ reading }) === true;
}

export function fitsStream(length: number, tokens: number[]) {
  return algorithm<boolean>({ stream: [length, tokens] }) === true;
}

export function fitsRuns(values: (number | null)[], length: number, ring = true) {
  return algorithm<boolean>({ runs: { length, ring, values } }) === true;
}
