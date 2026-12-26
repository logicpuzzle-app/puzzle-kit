/** The color fixes shading independently of the printed area. */
export function AreaMark({ x, y, size, dark, value }: {
  x: number; y: number; size: number; dark: boolean; value?: string;
}) {
  const ink = dark ? 'white' : '#171717';
  return <g data-area-color={dark ? 'black' : 'white'}>
    <rect x={x - size * .38} y={y - size * .38} rx={size * .075} width={size * .76} height={size * .76}
      fill={dark ? '#171717' : 'white'} stroke="#171717" strokeWidth={size * .03} />
    <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fontWeight="bold" fill={ink}
      fontSize={size * Math.min(.55, 1.04 / (value?.length || 1))}>{value ?? '?'}</text>
  </g>;
}
