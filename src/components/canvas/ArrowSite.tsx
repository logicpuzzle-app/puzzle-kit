import type { Point, NumberElement } from '../../types';
import type { ArrowPuzzle } from '../../constraints/schemas/arrowClues';

type ArrowSiteProps = Pick<NumberElement, 'value' | 'direction'> & {
  pid: ArrowPuzzle;
  point: Point;
  size: number;
};

export function ArrowSite({ pid, point, size, value, direction = 0 }: ArrowSiteProps) {
  const beam = pid === 'firefly';
  const angle = [0, 0, 180, -90, 90][direction];
  const number = value !== '?';
  const ink = '#171717';
  return <g data-arrow-site={pid} data-direction={direction} data-clue={value}
    transform={'translate(' + point.x + ' ' + point.y + ') scale(' + size / 100 + ')'}
    textAnchor="middle" fontWeight="bold">
    {beam ? <>
      <circle r={41} stroke={ink} strokeWidth={3.5} fill="white" />
      {!!direction && <circle cy={-31} r={7} fill={ink} transform={'rotate(' + angle + ')'} />}
      {number && <text dy="0.35em" fill={ink} fontSize={[0, 52, 39, 27][value.length] ?? 24}
        x={[0, 0, 0, 7, -7][direction]} y={[0, 7, -7, 0, 0][direction]}>{value}</text>}
    </> : <>
      <rect x={-50} y={-50} width={100} height={100} fill={ink} />
      {!!direction && <path transform={'translate(' + (number ? -24 : 0) + ' 0) rotate(' + angle + ')'}
        d="M0 17V-17 M-13 -4L0 -17L13 -4" fill="none" stroke="white" strokeWidth={6}
        strokeLinecap="round" strokeLinejoin="round" />}
      {number && <text dy="0.35em" fill="white" fontSize={60} x={direction ? 20 : 0} y={0}>{value}</text>}
    </>}
  </g>;
}
