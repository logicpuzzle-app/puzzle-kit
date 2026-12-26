import { useEffect } from 'react';
import { lattice } from '../constraints/helpers/lattice';
import { cardinalArrows, isRelationReading, arrowSymbol } from '../constraints/helpers/relationMarks';
import { readCellHint } from '../constraints/helpers/cellHints';
import type { ProgramSession } from '../rule-kit/session';
import { isTextInputTarget } from '../utils/textInputTarget';

const moves = {
  ArrowUp: [-1, 0, 'up'], ArrowRight: [0, 1, 'right'],
  ArrowDown: [1, 0, 'down'], ArrowLeft: [0, -1, 'left'],
} as const;

/** The cursor holds an exact cell reference. Re-query the active lattice on
 * each key, including after resizing or switching between Grid and Topology. */
export function useRelationKeys({ store, plan }: ProgramSession) {
  useEffect(() => {
    const reading = plan.symbolReading;
    if (!isRelationReading(reading)) return;
    function onKey(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.defaultPrevented ||
          isTextInputTarget(event.target) || document.querySelector('[aria-modal="true"]')) return;
      const state = store.getState();
      const { toolSettings, activeLayer: layer, cursorCell } = state;
      if (state.isSolverMode || state.isSolving || state.currentSchemaId !== null || state.workspaceSymbolReading !== reading ||
          !(layer === 'problem' || layer === 'answer' && plan.answer === 'arrows') ||
          toolSettings.currentCategory !== 'symbol') return;
      const move = Object.hasOwn(moves, event.key) ? moves[event.key as keyof typeof moves] : undefined;
      const letters = reading === 'region-letters' || reading === 'white-letters';
      const place = event.shiftKey && move && !letters && reading !== 'maze-marks' ? move[2] : letters && /^[a-zA-Z]$/.test(event.key)
        ? event.key : layer === 'answer' && /^[xX]$/.test(event.key) ? 'cross' :
        layer === 'problem' && event.key === '?' && readCellHint('question', reading) ? 'question' : undefined;
      const erase = event.key === 'Delete' || event.key === 'Backspace';
      const enter = event.key === ' ' && !(event.target instanceof HTMLElement && event.target.closest('button,summary,a'));
      if (!move && !place && !erase && !enter) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat && (enter || place)) return;
      const board = lattice({ ...state, referenceMode: state.useTopology ? 'topology' : 'grid' });
      const at = cursorCell === null ? board?.at(0, 0) : board?.cells.get(cursorCell);
      if (!board || !at) return;
      if (move && !place) {
        const next = board.at(at.row + move[0], at.col + move[1]);
        state.setCursorCell(next?.id ?? at.id);
        return;
      }
      state.setCursorCell(at.id);
      const old = Object.values(state.puzzle[layer].symbols).filter(s => s.pointType === 'cell' && s.cellId === at.id);
      if (old.length > 1) return;
      const hint = place && layer === 'problem' ? readCellHint(place, reading) : undefined;
      const arrow = cardinalArrows.find(a => a.token === place);
      const symbolType = enter ? toolSettings.overrideSymbolType : hint?.symbolType ??
        (place === 'cross' ? 'cross' : arrow && arrowSymbol);
      const rotation = enter ? toolSettings.symbolRotation : hint?.rotation ?? arrow?.rotation ?? 0;
      if (erase || enter && old[0]?.symbolType === symbolType && old[0]?.rotation === rotation) {
        if (old[0]) state.removeSymbol(old[0].id);
        return;
      }
      if (!symbolType) return;
      const id = state.addSymbol({ layer, cellId: at.id, pointType: 'cell', symbolType, rotation,
        color: layer === 'answer' ? '#1155aa' : '#000000', size: symbolType === 'cross' ? 'medium' : 'large',
        objectKey: symbolType });
      if (id) {
        state.setToolSettings({ overrideSymbolType: symbolType, symbolRotation: rotation,
          symbolSize: symbolType === 'cross' ? 'medium' : 'large' });
        state.setTool(symbolType === 'cross' ? 'symbol-cross' : 'symbol-circle', 'symbol');
      }
    }
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [store, plan]);
}
