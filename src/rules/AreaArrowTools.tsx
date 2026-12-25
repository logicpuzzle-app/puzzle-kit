import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Minus, Eraser } from 'lucide-react';
import { areaDirections, areaValue, rayName } from '../rule-kit/areaArrow';
import type { ProgramSession } from '../rule-kit/session';
import { resolveCellSelection } from '../utils/cellSelection';
import type { PenpaDirection } from '../utils/directionalClue';
import type { PuzzleStore } from '../store/slices/types';

const icons = { 0: Minus, 1: ArrowUp, 2: ArrowDown, 3: ArrowLeft, 4: ArrowRight };

function target(state: PuzzleStore) {
  if (!state.workspaceAreaArrows || state.currentSchemaId !== null || state.activeLayer !== 'problem' ||
      state.toolSettings.currentTool !== 'number-directional') return;
  const cell = resolveCellSelection(state, state.numberSelection);
  if (!cell) return;
  const matches = Object.entries(state.puzzle.problem.numbers)
    .filter(([, n]) => n.position === 'center' && n.cellId === cell.cellId);
  if (matches.length > 1) return;
  return { cellId: cell.cellId, entry: matches[0] };
}

export function AreaArrowTools({ session }: { session: ProgramSession }) {
  const { t } = useTranslation();
  const useBoard = session.store;
  const state = useBoard();
  const active = state.toolSettings.currentTool === 'number-directional';
  const selected = target(state);
  const clue = selected?.entry?.[1];

  function choose() {
    const board = useBoard.getState();
    board.setToolSettings({ numberPosition: 'center', numberInputMode: 'number', color: '#000000', arrowAngle: null });
    board.setTool('number-directional', 'number');
  }

  function set(direction: PenpaDirection, value: string) {
    const board = useBoard.getState();
    const current = target(board);
    if (!current || board.grid !== state.grid || board.topology !== state.topology ||
        current.cellId !== selected?.cellId || current.entry?.[1] !== clue) return;
    if (value === '') {
      if (current.entry) board.removeNumber(current.entry[0]);
    } else if (areaValue(value) && (clue?.value !== value || clue.direction !== direction)) {
      board.addNumber({ layer: 'problem', cellId: current.cellId, position: 'center', color: '#000000',
        size: 'large', direction, value });
    }
  }
  return <>
    <button type="button" className="btn-office" aria-pressed={active} onClick={choose}>
      {t('ruleDb.tool.clone-arrow')}
    </button>
    {active && <>
      <div className="flex flex-wrap justify-center gap-1" role="group" aria-label={t('ruleDb.arrowHeading')}>
        {areaDirections.map(direction => {
          const Icon = icons[direction];
          const label = t('ruleDb.arrow.' + rayName(direction));
          return <button key={direction} className="btn-office" type="button" title={label}
            aria-label={label} aria-pressed={clue?.direction === direction} disabled={!selected}
            onClick={() => set(direction, direction ? clue?.value ?? '?' : '?')}><Icon size={15} /></button>;
        })}
      </div>
      <label className="inline-flex gap-1 items-center">{t('ruleDb.arrowArea')}
        <input type="text" inputMode="numeric" className="input-office w-16" maxLength={4} disabled={!selected}
          value={clue?.value ?? ''} onFocus={e => e.currentTarget.select()}
          onChange={e => set(clue?.direction ?? 1, e.target.value.normalize('NFKC'))} />
      </label>
      <button className="btn-office" type="button" disabled={!selected} onClick={() => set(clue?.direction ?? 0, '?')}>?</button>
      <button className="btn-office" type="button" disabled={!clue} onClick={() => set(0, '')}
        aria-label={t('ruleDb.eraseArrow')} title={t('ruleDb.eraseArrow')}><Eraser size={15} /></button>
      <span>{t('ruleDb.pickArrow')}</span>
    </>}
  </>;
}
