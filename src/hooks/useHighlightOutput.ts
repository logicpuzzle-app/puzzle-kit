import { useContext, useMemo } from 'react';
import { FeedbackContext } from '../rule-kit/feedbackContext';
import { useCanvasRenderState } from './useCanvasRenderState';
import { constraintCatalog } from '../constraints/ConstraintCatalog';
import { getHighlightProvider, mergeHighlightOutputs, type HighlightContext, type HighlightOutput } from '../constraints/highlights';
import type { InputMode } from '../constraints/types';

export const useHighlightOutput = (): HighlightOutput | null => {
  const issue = useContext(FeedbackContext)?.issue;
  const {
    grid,
    puzzle,
    currentSchemaId,
    showConstraintLayer,
    activeLayer,
    currentInputMode,
    showAnswerLayer,
    isSolverMode,
    isSolving,
    isHighlightRuleEnabled,
    useTopology,
    topology,
  } = useCanvasRenderState();

  return useMemo(() => {
    if (activeLayer !== 'answer' || !showAnswerLayer) return null;
    if (currentSchemaId === null && issue && !isSolverMode && !isSolving) {
      const { source, cells } = issue;
      if (!cells.length || source.grid !== grid || source.useTopology !== useTopology ||
          (useTopology && source.topology !== topology) ||
          source.puzzle.problem !== puzzle.problem || source.puzzle.answer !== puzzle.answer) return null;
      return { fills: cells.map(cellId => ({ cellId, color: '#dc2626', opacity: 0.24 })) };
    }
    if (!showConstraintLayer || !currentSchemaId) return null;
    const schema = constraintCatalog.getSchema(currentSchemaId);
    if (!schema || !schema.highlight || schema.highlight.length === 0) return null;

    const ctx: HighlightContext = {
      puzzle,
      grid,
      schema,
      topology: useTopology ? topology : null,
      referenceMode: useTopology ? 'topology' : 'grid',
      currentInputMode: currentInputMode as InputMode,
      activeLayer: 'answer',
    };

    const outputs: HighlightOutput[] = [];
    schema.highlight.forEach((rule) => {
      if (rule.scope !== 'play') return;
      if (!isHighlightRuleEnabled(rule.id, rule.defaultOn)) return;
      const provider = getHighlightProvider(rule.id);
      if (!provider) return;
      const output = provider(ctx, rule);
      if (output) outputs.push(output);
    });

    if (outputs.length === 0) return null;
    return mergeHighlightOutputs(outputs);
  }, [
    activeLayer,
    currentSchemaId,
    currentInputMode,
    grid,
    isSolverMode,
    isSolving,
    issue,
    isHighlightRuleEnabled,
    puzzle,
    showAnswerLayer,
    showConstraintLayer,
    topology,
    useTopology,
  ]);
};
