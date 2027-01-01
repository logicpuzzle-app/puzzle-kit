import { isPresetBoard } from '../rule-kit/diagnostics/assess';
import { hasPresetCheck } from '../rule-kit/programProvider';
import { PresetChecks } from './PresetChecks';
import { InputsProvider } from './shared/InputsProvider';
import { writePresetFile } from '../rule-kit/presetFile';
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { sameSolverInput } from '../store/slices/solverSlice';
import { RoomDigitOverflow } from '../rule-kit/rooms';
import { cancelBoardSolve, RuleSolverContext } from '../rule-kit/useBoardSolver';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Download } from 'lucide-react';
import { writeBoardFile } from '../rule-kit/boardFile';
import type { RuleRuntime } from '../rule-kit/runtime';
import { maxBytes } from './database';
import EditApp from '../EditApp';
import { useMediaQuery } from '../hooks/useMediaQuery';
import PlayerApp from '../PlayerApp';
import { PuzzleStoreProvider } from '../store/puzzleStoreContext';
import { ModalStoreProvider } from '../store/modalStoreContext';
import { ManualTools, ManualReview } from './ManualBoard';
import type { BoardSession } from '../rule-kit/session';
import { ProgramFeedback, ProgramGuide, ProgramTools } from './ProgramBoard';

export type BoardMode = 'edit' | 'play';

interface WorkspaceProps {
  session: BoardSession;
  initialMode: BoardMode;
  imported?: boolean;
  runtime?: RuleRuntime;
  onClose: () => void;
}

export function RuleWorkspace({ session, initialMode, imported, runtime, onClose }: WorkspaceProps) {
  const { t } = useTranslation();
  const shortScreen = useMediaQuery('(max-height: 760px)');
  const [mode, setMode] = useState(initialMode);
  const { store: useBoard, modals, schema } = session;
  const drawingTools = 'manual' in session ? <ManualTools session={session} /> :
    'plan' in session ? <ProgramTools session={session} /> : undefined;
  const preset = useBoard(state => !!schema && !!runtime && !imported && isPresetBoard(state, schema) &&
    hasPresetCheck(runtime, schema));
  const active = useMemo(() => 'program' in session && session.program
    ? { program: session.program, schemaId: session.schema?.pid ?? null } : null, [session]);
  useEffect(() => () => {
    const state = useBoard.getState();
    if (state.isSolving) cancelBoardSolve(state);
  }, [useBoard]);
  const solving = useBoard(s => s.isSolving);
  const preview = useBoard(s => s.isSolverMode);
  const [failure, setSaveError] = useState<{ source: BoardSession; reason: RoomDigitOverflow | 'other' }>();
  const saveError = failure?.source === session ? failure.reason : undefined;
  useLayoutEffect(() => {
    if (!saveError) return;
    const unsubscribe = useBoard.subscribe((next, prev) => {
      if (!sameSolverInput(next, prev) || next.puzzle.answer !== prev.puzzle.answer)
        setSaveError(undefined);
    });
    return unsubscribe;
  }, [useBoard, saveError]);
  function save() {
    if ('manual' in session) return;
    try {
      const content = 'plan' in session ? writeBoardFile(session, mode, runtime) : writePresetFile(session, mode);
      const file = new Blob([content], { type: 'application/json' });
      if (file.size > maxBytes) throw Error('File too large');
      const link = document.createElement('a');
      link.download = 'rule-board.json';
      link.href = URL.createObjectURL(file);
      try {
        link.click();
      } finally {
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      }
      setSaveError(undefined);
    } catch (error) {
      setSaveError({ source: session, reason: error instanceof RoomDigitOverflow ? error : 'other' });
    }
  }
  const current = useBoard(s => s.currentSchemaId);
  function switchMode(next?: BoardMode) {
    const state = useBoard.getState();
    if (state.isSolverMode) state.exitSolverMode();
    setSaveError(undefined);
    if (next) setMode(next);
    else onClose();
  }
  function restore() {
    const state = useBoard.getState();
    state.setCurrentSchemaId(schema?.pid ?? null);
    state.setActiveLayer(mode === 'edit' ? 'problem' : 'answer');
  }
  return (
    <div className="rule-workspace rule-canvas-workspace" data-program={'plan' in session || undefined}
      data-outlines={'plan' in session && session.plan.outlines ? true : undefined}>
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
          {!('manual' in session) && <button type="button" className="btn-office"
            disabled={solving || preview || current !== (schema?.pid ?? null)}
            onClick={save}><Download size={14} aria-hidden />{t('ruleDb.saveBoard')}</button>}
          {(['edit', 'play'] as const).map(m => (
            <button key={m} type="button" className={mode === m ? 'btn-office-primary' : 'btn-office'}
              disabled={solving} aria-pressed={mode === m} onClick={() => switchMode(m)}>
              {t(m === 'edit' ? 'ruleDb.problem' : 'ruleDb.answer')}
            </button>
          ))}
        </div>
        {saveError && <span className="text-red-800 text-xs" role="alert">{saveError === 'other'
          ? t('ruleDb.boardSaveError')
          : t('ruleDb.roomSaveError', { reason: t(saveError.messageKey, saveError.values) })}</span>}
      </div>
      {'manual' in session && <ManualReview session={session} />}
      <ProgramFeedback>
        {'plan' in session && <ProgramGuide session={session} />}
        <PuzzleStoreProvider store={useBoard}>
          <ModalStoreProvider store={modals}>
            <RuleSolverContext.Provider value={active}>
              <InputsProvider session={'plan' in session ? session : undefined}>
              {mode === 'edit' ? <EditApp temporary drawingTools={drawingTools} compactSolver={shortScreen && ('plan' in session || !!schema && preview)} /> :
                <PlayerApp temporary drawingTools={drawingTools} answerChecks={preset && runtime && schema ?
                  <PresetChecks runtime={runtime} schema={schema} store={useBoard} /> : undefined} />}
              </InputsProvider>
            </RuleSolverContext.Provider>
          </ModalStoreProvider>
        </PuzzleStoreProvider>
      </ProgramFeedback>
    </div>
  );
}
