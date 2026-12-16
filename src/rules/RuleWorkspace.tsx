import { useEffect, useMemo, useState } from 'react';
import { cancelBoardSolve, RuleSolverContext } from '../rule-kit/useBoardSolver';
import { useTranslation } from 'react-i18next';
import { ArrowLeft } from 'lucide-react';
import EditApp from '../EditApp';
import PlayerApp from '../PlayerApp';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { ModalStoreProvider } from '../store/modalStoreContext';
import { ManualTools, ManualReview } from './ManualBoard';
import type { BoardSession } from '../rule-kit/session';
import { ProgramGuide, ProgramTools } from './ProgramBoard';

export type BoardMode = 'edit' | 'play';

interface WorkspaceProps {
  session: BoardSession;
  initialMode: BoardMode;
  imported?: boolean;
  onClose: () => void;
}

export function RuleWorkspace({ session, initialMode, imported, onClose }: WorkspaceProps) {
  const { t } = useTranslation();
  const [mode, setMode] = useState(initialMode);
  const { store: useBoard, modals, schema } = session;
  const drawingTools = 'manual' in session ? <ManualTools session={session} /> :
    'plan' in session ? <ProgramTools session={session} /> : undefined;
  const active = useMemo(() => 'program' in session && session.program
    ? { program: session.program, schemaId: session.schema?.pid ?? null } : null, [session]);
  useEffect(() => () => {
    const state = useBoard.getState();
    if (state.isSolving) cancelBoardSolve(state);
  }, [useBoard]);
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
    state.setCurrentSchemaId(schema?.pid ?? null);
    state.setActiveLayer(mode === 'edit' ? 'problem' : 'answer');
  }
  return (
    <div className="rule-workspace rule-canvas-workspace">
      <div className="rule-workspace-bar">
        <button type="button" className="btn-office" disabled={solving} onClick={() => switchMode()}>
          <ArrowLeft size={16} aria-hidden />{t('ruleDb.back')}
        </button>
        <strong>{'plan' in session ? session.name : 'manual' in session ? session.manual.name : t(session.schema.nameKey, session.schema.name)}</strong>
        <span className="text-office-text-secondary text-xs">{t(imported ? 'ruleDb.importedBoard' : session.example ? 'ruleDb.sample' : 'ruleDb.session')}</span>
        {current !== (schema?.pid ?? null) && (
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
      {'manual' in session && <ManualReview session={session} />}
      {'plan' in session && <ProgramGuide session={session} />}
      <PuzzleStoreProvider store={useBoard}>
        <ModalStoreProvider store={modals}>
          <RuleSolverContext.Provider value={active}>
            {mode === 'edit' ? <EditApp temporary drawingTools={drawingTools} /> : <PlayerApp temporary drawingTools={drawingTools} />}
          </RuleSolverContext.Provider>
        </ModalStoreProvider>
      </PuzzleStoreProvider>
    </div>
  );
}
