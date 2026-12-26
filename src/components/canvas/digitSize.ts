import { entryProfile } from '../../constraints/inputProfile';
import { siteMark } from '../../constraints/helpers/digitSites';
import { sharesDigit, type NumberSpec } from '../../constraints/helpers/numberSpec';
import type { DataLayerType, NumberElement, PuzzleElements } from '../../types';

export function sharedDigitCells(specs: Partial<Record<DataLayerType, NumberSpec>> | undefined, problem: PuzzleElements) {
  const sites = specs?.answer?.sites;
  if (sites === 'stones' || sites === 'squares') return new Set(Object.values(problem.symbols)
    .filter(s => siteMark(sites, s) === (sites === 'stones' ? 'stone' : 'some-number')).map(s => s.cellId));
  const spec = specs?.problem;
  if (!spec?.sharedClue) return;
  return new Set(Object.values(problem.numbers).filter(n => n.layer === 'problem' && n.position === 'center' &&
    sharesDigit(spec, n.value)).map(n => n.cellId));
}

export function presetDigits(pid: string | null): NumberSpec | undefined {
  const kind = entryProfile(pid);
  if (!kind) return;
  return { min: 1, marks: [], ...(kind === 'circles' && { sites: 'circles', clueFrame: 'circle' }) };
}

/** Keep long decimal entries inside their cell in both play and preview.
 * Other canvas tools retain their selected text size. */
export function digitSize(num: NumberElement, cellSize: number, digits: NumberSpec | undefined) {
  const scale = num.size === 'large' ? 0.7 : num.size === 'small' ? 0.3 : 0.5;
  if (digits?.sites === 'circles') return cellSize * Math.min(scale, 0.55, 1.02 / num.value.length);
  if (digits && num.position === 'center' && /^\d{3,}$/.test(num.value)) {
    return cellSize * Math.min(scale, 1.35 / num.value.length);
  }
  return cellSize * scale;
}
