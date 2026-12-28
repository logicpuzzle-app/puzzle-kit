import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import type { AnswerLayer } from '../../rule-kit/shared/profile';
import { inputView } from '../../rule-kit/shared/actions';
import { chooseClue, clueTools, type Choice } from '../../rule-kit/shared/tools';
import type { ProgramSession } from '../../rule-kit/session';
import { InputsContext } from './context';
import { CanvasOverride } from '../../components/canvas/CanvasOverride';
import { InputCanvas } from './InputCanvas';
import './inputs.css';

const canvas = { Canvas: InputCanvas };

export function InputsProvider({ session, children }: { session?: ProgramSession; children: ReactNode }) {
  return session?.plan.shared ? <Inputs session={session}>{children}</Inputs> : children;
}

function Inputs({ session, children }: { session: ProgramSession; children: ReactNode }) {
  const { i18n } = useTranslation();
  const { store: useBoard, plan: { shared }, program: { inputs } } = session;
  const source = useBoard(useShallow(s => ({
    puzzle: s.puzzle, grid: s.grid, topology: s.topology, useTopology: s.useTopology,
    schema: s.currentSchemaId, trialStack: s.trialStack,
  })));
  const problem = useBoard(s => s.activeLayer === 'problem' && !s.isPlayerMode);
  const preview = useBoard(s => s.isSolving || s.isSolverMode || !!s.previewGrid);
  const view = useMemo(() => {
    if (!shared || !inputs || source.schema !== null) return;
    try {
      return inputView(useBoard.getState(), shared, inputs);
    } catch {
      return;
    }
  }, [source, useBoard, shared, inputs]);
  const [draft, setDraft] = useState<Choice>();
  const [selectedLayer, setLayer] = useState<AnswerLayer>();
  const [answer, setAnswer] = useState(1);
  const [eraser, setEraser] = useState<boolean>();
  const [invalid, setInvalid] = useState<typeof source>();
  const available = view && clueTools(view);
  const growth = draft?.tool === 'growth' && shared?.fields?.includes('growthArrows');
  const layer = selectedLayer && shared?.layers.includes(selectedLayer) ? selectedLayer :
    shared?.genre === 'fire-walk' ? 'line' : shared!.layers[0];
  const palette = view?.answer.layers.find(part => part.layer === layer)?.choices;
  const selected = palette?.length && !palette.some(([n]) => Number(n) === answer) ? Number(palette[0][0]) : answer;
  const choice = draft && (available?.includes(draft.tool) || growth) ? draft : (view ? chooseClue(view, available![0]) :
    { tool: '', values: [], direction: '', wall: '' });
  return <InputsContext.Provider value={{
    session, view, english: i18n.language.startsWith('en'), problem, preview, choice,
    setChoice(next) {
      setDraft(typeof next === 'function' ? next(choice) : next);
      setInvalid(undefined);
      setEraser(undefined);
    },
    layer, answer: selected,
    setAnswer(n, next) { setLayer(next); setAnswer(n); setEraser(undefined); setInvalid(undefined); },
    erase: eraser === problem,
    setErase(active, next) {
      if (next && next !== layer) {
        setLayer(next);
        setAnswer(1);
      }
      setEraser(active ? problem : undefined);
      setInvalid(undefined);
    },
    invalid: invalid === source,
    reject: rejected => setInvalid(rejected ? source : undefined),
  }}>
    <CanvasOverride.Provider value={canvas}>{children}</CanvasOverride.Provider>
  </InputsContext.Provider>;
}
