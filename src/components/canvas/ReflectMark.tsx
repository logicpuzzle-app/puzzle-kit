import type { Mirror } from '../../constraints/helpers/reflectClues';

interface Props {
  mark: Mirror;
  length?: number;
}

const corners = {
  'bend-rd': [-1, -1], 'bend-dl': [1, -1], 'bend-ur': [-1, 1], 'bend-lu': [1, 1],
} as const;

/** Centred in a 100 by 100 view. Keep the middle of both paths open. */
export function ReflectMark({ mark, length }: Props) {
  if (mark === 'junction') return (
    <path d="M-12 -34 H12 V-12 H34 V12 H12 V34 H-12 V12 H-34 V-12 H-12 Z"
      stroke="currentColor" strokeWidth={5} fill="none" strokeLinejoin="round" />
  );
  const [x, y] = corners[mark];
  const size = !length || length < 10 ? 34 : length < 100 ? 27 : 20;
  return <>
    <path d="M47 47 H-39 L47 -39 Z" transform={'scale(' + x + ' ' + y + ')'} fill="currentColor" />
    {length !== undefined && <text x={x * 24} y={y * 25} fontWeight="bold" fontSize={size}
      textAnchor="middle" dominantBaseline="central" fill="white">{length}</text>}
  </>;
}
