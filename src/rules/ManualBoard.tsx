import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { DrawingSession } from '../rule-kit/session';
import { drawingTools, type DrawingTool } from '../lib/rule-kit';

export function ManualTools({ session }: { session: DrawingSession }) {
  const { t } = useTranslation();
  const useBoard = session.store;
  const tool = useBoard(state => state.toolSettings.currentTool);
  const layer = useBoard(state => state.activeLayer);
  const suggested = session.manual.inputs[layer === 'problem' ? 'problem' : 'answer'];
  const keys = Object.keys(drawingTools) as DrawingTool[];
  return <div className="manual-tools" role="group" aria-label={t('ruleDb.drawingTools')}>
    {[suggested, ...keys.filter(key => key !== suggested)].map(key => {
      const [next, category] = drawingTools[key];
      return <button type="button" key={key} className="btn-office" aria-pressed={tool === next}
        onClick={() => {
          const state = useBoard.getState();
          if (category === 'line') state.setToolSettings({ lineGridPoints: ['cell'] });
          if (category === 'edge') state.setToolSettings({ lineGridPoints: ['vertex'] });
          state.setTool(next, category);
        }}>
        {t('ruleDb.draw.' + key)}
      </button>;
    })}
  </div>;
}

export function ManualReview({ session }: { session: DrawingSession }) {
  const { t } = useTranslation();
  const { manual, store: useBoard } = session;
  const puzzle = useBoard(state => state.puzzle);
  const [review, setReview] = useState({ puzzle, marks: new Set<string>() });
  const marks = review.puzzle === puzzle ? review.marks : new Set<string>();
  return <details className="manual-review">
    <summary>
      {t('ruleDb.review', { checked: marks.size, total: manual.constraints.length })}
      <span>{t('ruleDb.manualOnly')}</span>
    </summary>
    <p>{t('ruleDb.manualNote')}</p>
    <ol lang={manual.language}>{manual.constraints.map(({ text, ref }) =>
      <li key={ref}><label>
        <input type="checkbox" checked={marks.has(ref)} onChange={e => {
          const next = new Set(marks);
          if (e.target.checked) next.add(ref);
          else next.delete(ref);
          setReview({ puzzle, marks: next });
        }} />
        {text}
      </label></li>)}</ol>
  </details>;
}
