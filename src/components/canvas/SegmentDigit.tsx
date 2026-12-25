const strokes = [
  [-5, -10, 5, -10], [5, -10, 5, 0], [5, 0, 5, 10], [-5, 10, 5, 10],
  [-5, 0, -5, 10], [-5, -10, -5, 0], [-5, 0, 5, 0],
] as const;

export function SegmentDigit({ mask, x, y, height }: { mask: number; x: number; y: number; height: number }) {
  return <g data-digit-strokes={mask} transform={`translate(${x} ${y}) scale(${height / 20})`}
    fill="none" stroke="currentColor" strokeWidth={2.35} strokeLinecap="round">
    {mask === 0 && <rect x={-5} y={-10} width={10} height={20} strokeDasharray="1 4" strokeWidth={1.4} />}
    {strokes.map(([x1, y1, x2, y2], i) => (mask & (1 << i)) !== 0 &&
      <line key={i} data-stroke={i} x1={x1} x2={x2} y1={y1} y2={y2} />)}
  </g>;
}
