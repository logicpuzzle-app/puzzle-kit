import type { Point } from '../../types';
import { directionFormats, type DirectionFormat } from '../../constraints/helpers/runValues';
import { hintPosition } from './ringHintLayout';

interface Props {
  text: string;
  format: DirectionFormat;
  center: Point;
  cellSize: number;
}

// Keep each number and its arrow together, in the same order as the editor.
// Draw arrow heads as paths even when the font has no matching glyph.
export function DirectionHint({ text, format, center, cellSize }: Props) {
  const { keys, arrowFirst } = directionFormats[format];
  const pairs = text.split(' ');
  const directed = pairs.some(token => token.length === 2);
  const stacked = directed && pairs.length === 2;
  const scale = pairs.length === 1 ? 0.56 : stacked ? 0.43 : directed ? 0.3 : 0.42;
  return pairs.map((token, index) => {
    const [dx, dy] = hintPosition(pairs.length, index);
    const x = center.x + (stacked ? 0 : dx) * cellSize;
    const y = center.y + (stacked ? (index - 0.5) * 0.43 : dy) * cellSize;
    const number = token[arrowFirst && token.length === 2 ? 1 : 0];
    const arrow = token.length === 2 && token[arrowFirst ? 0 : 1];
    const side = arrowFirst ? -1 : 1;
    return <g key={index} transform={`translate(${x} ${y}) scale(${cellSize * scale})`}>
      {arrow && <path transform={`translate(${side * 0.31} 0) rotate(${keys.indexOf(arrow) * 90})`}
        fill="none" stroke="currentColor" strokeWidth={0.09} strokeLinecap="round" strokeLinejoin="round"
        d="M0 .28V-.28 M-.22 -.06L0 -.28L.22 -.06" />}
      <text x={arrow ? -side * 0.32 : 0} y={0} fontSize={1} dominantBaseline="central">{number}</text>
    </g>;
  });
}
