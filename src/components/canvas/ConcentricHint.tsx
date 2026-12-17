import { useTranslation } from 'react-i18next';
import type { Run } from '../../constraints/helpers/runValues';

function band(values: Run[], offset: number, height: number, size: number) {
  if (!values.length) return null;
  const split = Math.ceil(values.length / 2);
  const rows = values.length <= 4 ? [values] : [values.slice(0, split), values.slice(split)];
  return rows.map((numbers, i) => {
    const label = numbers.join('·');
    const scale = Math.min(0.80 * height / rows.length, label.length <= 2 ? 0.36 : 0.31);
    const width = Math.min(0.86, scale * (0.61 * label.length - 0.27 * (numbers.length - 1)));
    const y = offset + height * ((i + 0.5) / rows.length - 0.5);
    return <text key={i} x={0} y={y * size} dominantBaseline="central" fontSize={scale * size}
      textLength={width * size} lengthAdjust="spacingAndGlyphs">{label}</text>;
  });
}

/** The separator stays visible for an absent inner or outer clue.
 * Reserve a second row below it when five to eight runs are given. */
export function ConcentricHint({ inner, outer, cellSize, center, ink }: {
  inner: Run[]; outer: Run[]; cellSize: number; center: { x: number; y: number }; ink: string;
}) {
  const { t } = useTranslation();
  const split = outer.length > 4 ? -0.15 : 0;
  const name = (key: string, runs: Run[]) => t(key) + ' ' + (runs.length ? runs.join(',') : t('ruleDb.rimEmpty'));
  return <g transform={`translate(${center.x} ${center.y})`} fill={ink}
    aria-label={name('ruleDb.innerRuns', inner) + ' / ' + name('ruleDb.outerRuns', outer)}>
    <g data-ring-band="inner">{band(inner, (split - 0.47) / 2, split + 0.39, cellSize)}</g>
    <line x1={-0.41 * cellSize} x2={0.41 * cellSize} y1={split * cellSize} y2={split * cellSize}
      stroke={ink} strokeWidth={Math.max(0.7, cellSize * 0.023)} />
    <g data-ring-band="outer">{band(outer, (split + 0.47) / 2, 0.39 - split, cellSize)}</g>
  </g>;
}
