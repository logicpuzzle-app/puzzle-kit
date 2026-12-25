import { tiles, type Tile } from '../../../constraints/helpers/answerTiles';
import type { angleMarks } from '../../../utils/vertexClueSymbols';
import type { SymbolProps } from './types';

type GlyphProps = Pick<SymbolProps, 'x' | 'y' | 'size' | 'color'>;

const shapes = new Map<string, Tile>([...tiles.diagonal, ...tiles.triangle].map(tile => [tile.symbol, tile]));
const triangles = {
  'triangle-nw': 'M0 0 H1 L0 1 Z', 'triangle-ne': 'M0 0 H1 V1 Z',
  'triangle-se': 'M1 0 V1 H0 Z', 'triangle-sw': 'M0 0 V1 H1 Z',
};

export function tileGlyph(type: string, { x, y, size, color }: GlyphProps) {
  const key = shapes.get(type)?.symbol;
  if (!key) return;
  return <g data-answer-tile={key} transform={`translate(${x - size/2} ${y - size/2}) scale(${size})`}>
    {key === 'diagonal-slash' || key === 'diagonal-backslash'
      ? <path d={key === 'diagonal-slash' ? 'M0 1 L1 0' : 'M0 0 L1 1'} stroke={color} strokeWidth=".07" />
      : key === 'triangle-white' ? <circle cx=".5" cy=".5" r=".085" fill={color} />
      : <path d={triangles[key]} fill="#171717" />}
  </g>;
}

const corners = {
  acute: '0,-.32 .31,.23 -.31,.23',
  'right-angle': '-.23,-.23 .23,-.23 .23,.23 -.23,.23',
  obtuse: '0,-.3 .285,-.093 .176,.243 -.176,.243 -.285,-.093',
};

export function angleGlyph(value: typeof angleMarks[number], { x, y, size, color }: GlyphProps) {
  return <g transform={`translate(${x} ${y}) scale(${size})`} data-vertex-clue={value}>
    {value === 'question' ? <>
      <circle r=".275" fill="white" stroke={color} strokeWidth=".04" />
      <text textAnchor="middle" dominantBaseline="central" fontSize=".46" fontWeight={650} fill={color}>?</text>
    </> : <polygon points={corners[value]} stroke={color} strokeWidth=".048" strokeLinejoin="round" fill="white" />}
  </g>;
}
