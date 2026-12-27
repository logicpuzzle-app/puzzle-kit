import type { GateMark } from '../../constraints/helpers/gateMarks';

export function SlalomMark({ mark, order }: { mark: GateMark; order?: number }) {
  if (mark === 'wall') return <rect x={-50} y={-50} width={100} height={100} fill="currentColor" />;
  if (mark === 'start') return <g>
    <circle r={34} stroke="currentColor" strokeWidth={5} fill="white" />
    <text x={0} y={1} fontSize={53} textAnchor="middle" dominantBaseline="central" fontWeight="bold" fill="currentColor">S</text>
  </g>;
  const vertical = mark === 'vertical';
  return <>
    <path d={vertical ? 'M0 -50 V50' : 'M-50 0 H50'} fill="none" stroke="currentColor" strokeWidth={5} strokeDasharray="14 11" strokeDashoffset={-5.5} />
    {order !== undefined && <text x={-25} y={-24} fontSize={order < 10 ? 38 : order < 100 ? 31 : order < 1000 ? 23 : 18}
      dominantBaseline="central" textAnchor="middle" fontWeight="bold" fill="currentColor"
      stroke="white" strokeWidth={5} paintOrder="stroke">{order}</text>}
  </>;
}
