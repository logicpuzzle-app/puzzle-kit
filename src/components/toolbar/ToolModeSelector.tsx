/**
 * ToolModeSelector - Input mode selector for constraint-aware mode
 *
 * Based on pzprjs inputModes system.
 * Shows tool buttons based on the current puzzle schema's inputModes.
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import type { InputMode } from '../../constraints/types';
import { TreePineIcon } from '../icons/AnimalIconComponents';
import { LineHint } from '../../rules/PerimeterTools';
import { usePuzzleStore, usePuzzleStoreApi } from '../../store/puzzleStoreContext';
import { fillOutside, fillPlacement, fillQuota } from '../../constraints/schemas/coloring';
import { boardCounts } from '../../constraints/helpers/boardCounts';
import { isPiece } from '../../constraints/schemas/divisions';
import { divisionProfile, entryProfile, fillProfile, givenShading } from '../../constraints/inputProfile';
import { INPUT_MODE_ICONS } from './RibbonIcons';

const markIcons = new Map<string, string>([
  ['forest', '▲'], ['tint', '◇'], ['water', '≋'], ['energy', 'ϟ'], ['piece', 'L'], ['lengths', '1?'],
  ['division-hole', '■'], ['point-circle', '○'], ['point-black', '●'], ['point-gray', '◍'], ['point-white', '○'],
  ['guide-star', '★'], ['guide-up', '↑'], ['guide-down', '↓'], ['guide-left', '←'], ['guide-right', '→'],
  ['star', '★'], ['tent', '▲'], ['water', '≋'],
]);

interface ToolModeSelectorProps {
  /** Available input modes from the constraint schema */
  modes: InputMode[];
  /** Currently selected mode */
  currentMode: InputMode;
  /** Callback when mode is changed */
  onModeChange: (mode: InputMode) => void;
}

function Quota({ stars, edit }: { stars: boolean; edit: boolean }) {
  const { t } = useTranslation();
  const { rows, cols } = usePuzzleStore(s => s.grid);
  const count = usePuzzleStore(s => s.puzzle.problem.ruleParameters?.clusterSize ?? boardCounts.clusterSize.initial);
  const setCount = usePuzzleStore(s => s.setClusterSize);
  const limit = Math.min(boardCounts.clusterSize.max(), stars ? Math.min(rows, cols) : rows * cols);
  const label = t(stars ? 'fill.starCount' : 'fill.islandSize');
  if (!edit) return <span className="text-sm">{label} {count}</span>;
  return <label className="flex items-center gap-1 text-sm">{label}
    <select className="input-office" value={count} onChange={e => setCount(Number(e.target.value))}>
      {count > limit && <option disabled value={count}>{count}</option>}
      {Array.from({ length: limit }, (_, i) => <option key={i + 1}>{i + 1}</option>)}
    </select>
  </label>;
}

export const ToolModeSelector: React.FC<ToolModeSelectorProps> = ({
  modes,
  currentMode,
  onModeChange,
}) => {
  const { t } = useTranslation();
  const store = usePuzzleStoreApi();
  const division = usePuzzleStore(s => divisionProfile(s.currentSchemaId));
  const divisionMode = division === 'letter' ? 'room-letter' : division === 'elbow' ? 'bend' :
    isPiece(division) ? 'piece' : division === 'compass' || division === 'lengths' ? division : undefined;
  const skyline = usePuzzleStore(s => s.activeLayer === 'problem' && !s.isPlayerMode && entryProfile(s.currentSchemaId) === 'skyline');
  const clue = usePuzzleStore(s => fillProfile(s.currentSchemaId)?.clue);
  const edit = usePuzzleStore(s => s.activeLayer === 'problem' && !s.isPlayerMode);
  const outside = edit && fillOutside(clue);
  const placement = fillPlacement(clue);
  const letters = edit && clue === 'letters';
  const shading = usePuzzleStore(s => givenShading(s.currentSchemaId));

  // Filter out info modes for display (they're not primary input modes)
  const displayModes = outside === 'outside-runs' ? [] : modes.filter(mode => !mode.startsWith('info-'));
  const infoModes = modes.filter(mode => mode.startsWith('info-'));

  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* Primary input mode buttons */}
      <div className="flex flex-wrap items-center gap-1">
        {displayModes.includes('intersection-0') && <span className="text-xs mr-1 max-[364px]:sr-only">{t('ruleDb.tool.vertex-side-count')}</span>}
        {displayModes.map((mode) => {
          if (mode.startsWith('intersection-')) {
            const value = mode.slice('intersection-'.length);
            const title = t('ruleDb.tool.vertex-side-count');
            const active = currentMode === mode;
            return <button key={mode} type="button"
              className={`min-w-9 min-h-9 text-sm rounded-sm border ${active
                ? 'bg-purple-600 text-white border-purple-600 font-bold'
                : 'border-office-border hover:bg-office-ribbon-hover'}`}
              aria-pressed={active} aria-label={title + ' ' + value} title={title}
              onClick={() => onModeChange(mode)}>{value}</button>;
          }
          const IconComponent = INPUT_MODE_ICONS[mode];
          const label = mode === 'number' && divisionMode ? divisionMode
            : mode === 'number' && letters ? 'letters'
            : mode === 'shade' && placement ? placement
            : mode === 'empty' && shading === 'unused' ? 'unused' : mode;
          return (
            <button
              key={mode}
              className={`flex items-center gap-1 px-2 py-1 text-xs rounded-sm border transition-colors ${
                currentMode === mode
                  ? 'bg-purple-600 text-white border-purple-600'
                  : 'bg-white border-office-border hover:bg-office-ribbon-hover'
              }`}
              aria-pressed={currentMode === mode}
              onClick={() => onModeChange(mode)}
              title={t(`inputMode.${label}.desc`, t(`inputMode.${label}`))}
            >
              {label === 'letters' ? <span aria-hidden className="font-semibold">A</span>
                : label === 'tree-clue' ? <TreePineIcon size={15} color="currentColor" /> :
                markIcons.has(label) ? <span aria-hidden>{markIcons.get(label)}</span>
                : label === 'guide-question' ? null : IconComponent ? <IconComponent size={14} /> : <span aria-hidden>?</span>}              <span>{t(`inputMode.${label}`)}</span>
            </button>
          );
        })}
      </div>

      {skyline && <LineHint store={store} reading="heights" />}
      {outside === 'line-count' && <LineHint store={store} reading={outside} countLabel={t('fill.' + clue)} />}
      {outside === 'outside-runs' && <LineHint store={store} runs />}
      {fillQuota(clue) && <Quota stars={clue === 'stars'} edit={edit} />}

      {/* Info mode buttons - shown separately, disabled until implemented */}
      {infoModes.length > 0 && (
        <>
          <div className="w-px h-6 bg-office-border mx-1" />
          <div className="flex items-center gap-1">
            {infoModes.map((mode) => {
              const IconComponent = INPUT_MODE_ICONS[mode];
              return (
                <button
                  key={mode}
                  disabled
                  className="flex items-center gap-1 px-2 py-1 text-xs rounded-sm border bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed"
                  title={t(`inputMode.${mode}.desc`, t(`inputMode.${mode}`) + ' (未実装)')}
                >
                  {IconComponent ? <IconComponent size={14} /> : <span>ℹ</span>}
                  <span>{t(`inputMode.${mode}`)}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};
