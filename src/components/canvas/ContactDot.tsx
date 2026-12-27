import type { Tone } from '../../constraints/helpers/fillMarks';
import { guideDirection, guideSymbol, mazeCode, mazeSymbol } from '../../constraints/helpers/fillMarks';
import { StarSymbol } from './symbols/BasicSymbols';

const ink: Record<Tone, string> = { white: 'white', black: '#151515', gray: '#9c9c9c', one: 'white' };
type Center = { x: number; y: number };

export function ContactDot({ center: { x, y }, size, tone }: { center: Center; size: number; tone: Tone }) {
  const radius = size * (tone === 'one' ? .112 : .135);
  return <g data-contact-dot={tone}>
    <circle cx={x} cy={y} r={radius + size * .028} fill="white" />
    <circle cx={x} cy={y} r={radius} stroke="#141414" strokeWidth={size * .036} fill={ink[tone]} />
  </g>;
}

export function MazeMark({ center: { x, y }, size, symbol }: {
  center: Center; size: number; symbol: string;
}) {
  if (!mazeCode(symbol)) return null;
  const both = symbol === mazeSymbol.both;
  return <g data-maze-clue={symbol} transform={'translate(' + x + ' ' + y + ')'} fill="#181818">
    {symbol === mazeSymbol.circle ? <circle r={size * .29} stroke="#181818" strokeWidth={size * .056} fill="none" /> :
      symbol === mazeSymbol.triangle ? <path d="M0 -.34L.33 .25H-.33Z" transform={'scale(' + size + ')'}
        fill="none" stroke="#181818" strokeWidth=".056" strokeLinejoin="round" /> :
        <text textAnchor="middle" dominantBaseline="central" fontWeight={700} fontSize={size * (both ? .42 : .66)}>
          {both ? 'S/G' : symbol === mazeSymbol.start ? 'S' : 'G'}
        </text>}
  </g>;
}

export function GuideMark({ center: { x, y }, size, symbol, shared }: {
  center: Center; size: number; symbol: string; shared: boolean;
}) {
  const goal = symbol === guideSymbol.star;
  const dir = guideDirection(symbol);
  if (!goal && dir < 0) return null;
  const x0 = x + (shared ? size * (goal ? -.2 : .2) : 0);
  const scale = size * (shared ? .48 : .81);
  return <g data-guide-clue={goal ? 'star' : dir}>
    {goal ? <StarSymbol x={x0} y={y} size={scale} color="#191919" fillColor="#191919" rotation={0} /> :
      dir === 0 ? <text x={x0} y={y} fontSize={scale * .82} textAnchor="middle" dominantBaseline="central">?</text> :
      <path transform={'translate(' + x0 + ' ' + y + ') rotate(' + [0,0,180,-90,90][dir] + ') scale(' + scale + ')'}
        d="M0 .34V-.34M-.25-.09L0-.34 .25-.09" stroke="#181818" strokeWidth=".092"
        strokeLinecap="round" strokeLinejoin="round" fill="none" />}
  </g>;
}
