import { goal, roomArrows } from '../../constraints/helpers/roomDirections';

/** Centred in a 100×100 square so the input and the board use the same signs. */
export function RoomSignIcon({ value }: { value: string }) {
  if (value === goal) return <circle r={30} fill="currentColor" />;
  const arrow = roomArrows.findIndex(mark => mark === value);
  if (arrow !== -1) return <path transform={'rotate(' + [0, 180, -90, 90][arrow] + ')'}
    fill="none" stroke="currentColor" strokeWidth={8} strokeLinejoin="round" strokeLinecap="round"
    d="M0 34 V-32 M-24 -6 L0 -32 24 -6" />;
  if (value === '?') return <text textAnchor="middle" dominantBaseline="central"
    fontWeight="bold" fontSize={76} fill="currentColor">?</text>;
  return <g fill="none" stroke="currentColor" strokeWidth={7} strokeLinejoin="round">
    {value === '○' && <circle r={32} />}
    {value === '△' && <path d="M0 -36 L37 29 H-37 Z" />}
    {value === '□' && <rect x={-30} y={-30} width={60} height={60} />}
    {value === '◇' && <path d="M0 -39 L34 0 L0 39 L-34 0 Z" />}
  </g>;
}
export function CellSign({ value, center, cellSize, color }: {
  value: string; center: { x: number; y: number }; cellSize: number; color: string;
}) {
  return <g data-room-sign={value} color={color}
    transform={'translate(' + center.x + ' ' + center.y + ') scale(' + cellSize / 100 + ')'}>
    <RoomSignIcon value={value} />
  </g>;
}
