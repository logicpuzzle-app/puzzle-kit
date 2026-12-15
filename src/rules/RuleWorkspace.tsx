import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';
import EditApp from '../EditApp';
import PlayerApp from '../PlayerApp';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { ModalStoreProvider } from '../store/modalStoreContext';
import type { RuleSession } from '../rule-kit/session';

export type BoardMode = 'edit' | 'play';

interface WorkspaceProps {
  session: RuleSession;
  initialMode: BoardMode;
  onClose: () => void;
}

export function RuleWorkspace({ session, initialMode, onClose }: WorkspaceProps) {
  const { t } = useTranslation();
  const [mode, setMode] = useState(initialMode);
  const { store: useBoard, modals, schema } = session;
  const solving = useBoard(s => s.isSolving);
  const current = useBoard(s => s.currentSchemaId);
  function switchMode(next?: BoardMode) {
    const state = useBoard.getState();
    if (state.isSolverMode) state.exitSolverMode();
    if (next) setMode(next);
    else onClose();
  }
  function restore() {
    const state = useBoard.getState();
    state.setCurrentSchemaId(schema.pid);
    state.setActiveLayer(mode === 'edit' ? 'problem' : 'answer');
  }
  return (
    <div className="rule-workspace">
      <div className="rule-workspace-bar">
        <button type="button" className="btn-office" disabled={solving} onClick={() => switchMode()}>
          <ArrowLeft size={16} aria-hidden />{t('ruleDb.back')}
        </button>
        <strong>{t(schema.nameKey, schema.name)}</strong>
        <span className="text-office-text-secondary text-xs">{t(session.example ? 'ruleDb.sample' : 'ruleDb.session')}</span>
        {current !== schema.pid && (
          <button className="btn-office" disabled={solving} onClick={restore}>{t('ruleDb.restore')}</button>
        )}
        <div className="ml-auto flex gap-1">
          {(['edit', 'play'] as const).map(m => (
            <button key={m} type="button" className={mode === m ? 'btn-office-primary' : 'btn-office'}
              disabled={solving} aria-pressed={mode === m} onClick={() => switchMode(m)}>
              {t(m === 'edit' ? 'ruleDb.problem' : 'ruleDb.answer')}
            </button>
          ))}
        </div>
      </div>
      <PuzzleStoreProvider store={useBoard}>
        <ModalStoreProvider store={modals}>
          {mode === 'edit' ? <EditApp temporary /> : <PlayerApp temporary />}
        </ModalStoreProvider>
      </PuzzleStoreProvider>
    </div>
  );
}
