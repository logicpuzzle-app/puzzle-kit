import type { LitsContext } from './litsBorders';
import { cellReport } from '../validators/projection';
import { lighting } from '../validators/shading';

/** The guide and the three validation rules use the same light segments. */
export function illumination(ctx: LitsContext) {
  const result = cellReport(ctx, lighting);
  return result && { lit: new Set(result.highlights) };
}
