import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { hexRoomSide, hexRoomTargets } from '../../constraints/helpers/hexRoomBorders';
import { lattice } from '../../constraints/helpers/lattice';
import { usePuzzleStoreApi } from '../../store/puzzleStoreContext';
import type { PuzzleStore } from '../../store/slices/types';

type Sides = NonNullable<ReturnType<typeof hexRoomTargets>>;
type Side = Sides[number];

interface Props {
  sides: Sides;
  state: PuzzleStore;
  editable: boolean;
  label: (index: number) => string;
}

export function HexRoomBorders({ sides, state, editable, label }: Props) {
  const { t } = useTranslation();
  const store = usePuzzleStoreApi();
  const pressed = useRef<{ state: PuzzleStore; side: Side } | null>(null);
  const toggle = (side: Side) => {
    const live = store.getState();
    if (!editable || live.currentSchemaId !== null || !live.workspaceHexRooms || live.isPlayerMode ||
        live.activeLayer !== 'problem' || live.toolSettings.currentTool !== 'edge-normal' || live.isSolverMode ||
        live.isSolving || live.previewGrid || live.grid !== state.grid || live.topology !== state.topology ||
        live.useTopology !== state.useTopology || live.puzzle.problem !== state.puzzle.problem) return;
    const board = lattice({ ...live, referenceMode: live.useTopology ? 'topology' : 'grid' });
    const current = hexRoomTargets(board, live.puzzle.problem.lines);
    const match = current && hexRoomSide(current, side.placement);
    if (!match || match.first !== side.first || match.second !== side.second || match.lineId !== side.lineId) return;
    if (match.lineId !== undefined) live.removeLine(match.lineId);
    else live.addLine(match.placement);
  };

  const marked = sides.flatMap(side => side.lineId !== undefined ? [{ id: side.lineId, points: side.points }] : []);
  return <>
    <g pointerEvents="none" strokeLinecap="round">
      {/* Draw the halo underneath the entire network. A new segment must
          not cut a white gap at a three-way junction. */}
      <path stroke="white" strokeWidth={.145} fill="none" d={marked.map(({ points: [a, b] }) =>
        'M' + a.join(' ') + 'L' + b.join(' ')).join(' ')} />
      {marked.map(({ id, points: [[x1, y1], [x2, y2]] }) =>
        <line key={id} data-hex-divider="" x1={x1} y1={y1} x2={x2} y2={y2} stroke="#111827" strokeWidth={.09} />)}
    </g>
    {editable && sides.map(side => {
      const { first, second, from, to, points: [[x1, y1], [x2, y2]] } = side;
      // Keep the target away from vertices where three sides meet.
      const dx = (x2 - x1) * .12, dy = (y2 - y1) * .12;
      return <line key={JSON.stringify([from, to])} data-hex-side="" role="button" tabIndex={0}
        aria-pressed={side.lineId !== undefined} aria-label={t('ruleDb.hexBorder', { from: label(first), to: label(second) })}
        x1={x1 + dx} x2={x2 - dx} y1={y1 + dy} y2={y2 - dy}
        stroke="transparent" strokeWidth={.42} pointerEvents="stroke"
        onPointerDown={event => {
          if (event.isPrimary && event.button === 0) pressed.current = { state, side };
        }}
        onPointerCancel={() => { pressed.current = null; }}
        onClick={event => {
          const pending = pressed.current;
          pressed.current = null;
          if (event.detail && (!pending || pending.side !== side || pending.state.puzzle.problem !== state.puzzle.problem)) return;
          toggle(side);
        }}
        onKeyDown={event => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          event.stopPropagation();
          if (!event.repeat) toggle(side);
        }} />;
    })}
  </>;
}
