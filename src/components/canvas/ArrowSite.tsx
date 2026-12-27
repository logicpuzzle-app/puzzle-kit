import type { Point, NumberElement } from '../../types';
import type { ArrowPuzzle } from '../../constraints/schemas/arrowClues';

type ArrowSiteProps = Pick<NumberElement, 'value' | 'direction' | 'clueShade'> & {
  pid: ArrowPuzzle;
  point: Point;
  size: number;
};

export function ArrowSite({ pid, point, size, value, direction = 0, clueShade }: ArrowSiteProps) {
  const beam = pid === 'firefly';
  const angle = [0, 0, 180, -90, 90][direction];
  const number = value !== '?';
  const ink = '#171717';
  const wall = pid === 'castle';
  const fg = !wall || clueShade === 'black' ? 'white' : ink;
  const bg = !wall || clueShade === 'black' ? ink : clueShade ?? '#c4c4c4';
  return <g data-arrow-site={pid} data-direction={direction} data-clue={value}
    transform={'translate(' + point.x + ' ' + point.y + ') scale(' + size / 100 + ')'}
    textAnchor="middle" fontWeight="bold">
    {pid === 'yajisoko' ? value === 'box' ?
      <rect data-box="start" x={-33} y={-33} width={66} height={66} fill="#fff1c3" stroke={ink} strokeWidth={6} /> :
      value === 'wall' ? <rect x={-50} y={-50} width={100} height={100} fill={ink} /> : <>
        {!!direction && <path transform={'translate(-25 -25) rotate(' + angle + ')'}
          d="M0 15V-15 M-11 -4L0 -15L11 -4" fill="none" stroke={ink} strokeWidth={5}
          strokeLinecap="round" strokeLinejoin="round" />}
        <text x={direction ? 23 : 0} y={-25} dominantBaseline="central" fontSize={[0, 42, 32, 24][value.length] ?? 18}
          fill={ink} stroke="white" strokeWidth={3} paintOrder="stroke">{value}</text>
      </> : beam ? <>
      <circle r={41} stroke={ink} strokeWidth={3.5} fill="white" />
      {!!direction && <circle cy={-31} r={7} fill={ink} transform={'rotate(' + angle + ')'} />}
      {number && <text dy="0.35em" fill={ink} fontSize={[0, 52, 39, 27][value.length] ?? 24}
        x={[0, 0, 0, 7, -7][direction]} y={[0, 7, -7, 0, 0][direction]}>{value}</text>}
    </> : <>
      {wall ? <rect data-castle-wall={clueShade ?? 'gray'} x={-47} y={-47} width={94} height={94}
        fill={bg} stroke={ink} strokeWidth={5} /> : <rect x={-50} y={-50} width={100} height={100} fill={ink} />}
      {!!direction && <path transform={'translate(' + (number ? -24 : 0) + ' 0) rotate(' + angle + ')'}
        d="M0 17V-17 M-13 -4L0 -17L13 -4" fill="none" stroke={fg} strokeWidth={6}
        strokeLinecap="round" strokeLinejoin="round" />}
      {number && <text dy="0.35em" fill={fg} fontSize={wall ? [0,50,38,25][value.length] ?? 22 : 60} x={direction ? 17 : 0} y={0}>{value}</text>}
    </>}
  </g>;
}
