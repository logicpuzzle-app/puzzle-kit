/** Centred in a 100×100 square so the input and the board use the same signs. */
export function RoomSignIcon({ value }: { value: string }) {
  if (value === '?') return <text textAnchor="middle" dominantBaseline="central"
    fontWeight="bold" fontSize={76} fill="currentColor">?</text>;
  return <g fill="none" stroke="currentColor" strokeWidth={7} strokeLinejoin="round">
    {value === '○' && <circle r={32} />}
    {value === '△' && <path d="M0 -36 L37 29 H-37 Z" />}
    {value === '□' && <rect x={-30} y={-30} width={60} height={60} />}
    {value === '◇' && <path d="M0 -39 L34 0 L0 39 L-34 0 Z" />}
  </g>;
}
