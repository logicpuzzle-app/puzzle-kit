/**
 * ToolModeSelector - Input mode selector for constraint-aware mode
 *
 * Based on pzprjs inputModes system.
 * Shows tool buttons based on the current puzzle schema's inputModes.
 */

import React from 'react';
import { shipParts } from '../../constraints/helpers/fleet';
import { BattleshipSymbol } from '../canvas/symbols/BattleshipSymbols';
import { CurveList } from './CurveList';
import { PieceList } from './PieceList';
import { jointMark, joints } from '../../utils/vertexClueSymbols';
import { tileLabels } from '../../constraints/helpers/answerTiles';
import { tileGlyph } from '../canvas/symbols/GeometrySymbols';
import { useTranslation } from 'react-i18next';
import type { InputMode } from '../../constraints/types';
import { TreePineIcon } from '../icons/AnimalIconComponents';
import { LineHint } from '../../rules/PerimeterTools';
import { usePuzzleStore, usePuzzleStoreApi } from '../../store/puzzleStoreContext';
import { fillOutside, fillPlacement, fillQuota } from '../../constraints/schemas/coloring';
import { abcFits, abcLetters, sumDigitsFit, sumLimit } from '../../constraints/helpers/entryClues';
import { alphabet } from '../../constraints/helpers/cellLetters';
import { entryRim } from '../../constraints/schemas/numberEntries';
import { boardCounts } from '../../constraints/helpers/boardCounts';
import { isPiece } from '../../constraints/schemas/divisions';
import { divisionProfile, entryProfile, fillProfile, givenShading } from '../../constraints/inputProfile';
import { INPUT_MODE_ICONS } from './RibbonIcons';

const markIcons = new Map<string, string>([
  ['ship-water', '≋'],
  ['joint-dot', '●'], ['room-arrow', '↑'], ['abc-letter', 'A'], ['forest', '▲'], ['tint', '◇'], ['water', '≋'], ['energy', 'ϟ'], ['piece', 'L'], ['lengths', '1?'],
  ['growth-square', '■'], ['growth-arrow', '→'], ['growth-block', '×'],
  ['division-hole', '■'], ['division-gray', '▨'], ['balloon-gray', '▨'], ['point-circle', '○'], ['point-black', '●'], ['point-gray', '◍'], ['point-white', '○'], ['road-triangle', '△'],
  ['pencil-up', '▲'], ['pencil-down', '▼'], ['pencil-left', '◀'], ['pencil-right', '▶'],
  ['maze-start', 'S'], ['maze-goal', 'G'], ['maze-circle', '○'], ['maze-triangle', '△'], ['maze-both', 'S/G'],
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

function SeparateString({ edit }: { edit: boolean }) {
  const { t } = useTranslation();
  const separate = usePuzzleStore(s => s.puzzle.problem.ruleParameters?.separateString ?? false);
  const setSeparate = usePuzzleStore(s => s.setSeparateString);
  if (!edit) return <span className="text-sm">{t(separate ? 'balloon.separate' : 'balloon.touch')}</span>;
  return <label className="inline-flex items-center gap-1.5 py-1 text-sm">
    <input type="checkbox" checked={separate} onChange={event => setSeparate(event.target.checked)} />
    {t('balloon.separate')}
  </label>;
}

function FloorLimit({ edit }: { edit: boolean }) {
  const { t } = useTranslation();
  const unlimited = usePuzzleStore(s => s.puzzle.problem.ruleParameters?.unlimitedFloors ?? false);
  const setUnlimited = usePuzzleStore(s => s.setUnlimitedFloors);
  if (!edit) return unlimited ? <span className="text-sm">{t('bdwalk.unlimited')}</span> : null;
  return <label className="inline-flex items-center gap-1.5 py-1 text-sm">
    <input type="checkbox" checked={unlimited} onChange={event => setUnlimited(event.target.checked)} />
    {t('bdwalk.unlimited')}
  </label>;
}

function SumDigits({ edit }: { edit: boolean }) {
  const { t } = useTranslation();
  const { rows, cols } = usePuzzleStore(s => s.grid);
  const puzzle = usePuzzleStore(s => s.puzzle);
  const setCount = usePuzzleStore(s => s.setRuleCount);
  const max = sumLimit(puzzle.problem, rows, cols);
  if (!edit) return <span className="text-sm">{t('ruleDb.sumDigits')} 1–{max}</span>;
  return <label className="flex items-center gap-1 text-sm">{t('ruleDb.sumDigits')}
    <select className="input-office" value={max} onChange={e => setCount('sumDigits', Number(e.target.value))}>
      {!max && <option disabled value={0}>—</option>}
      {Array.from({ length: boardCounts.sumDigits.max() }, (_, i) =>
        <option key={i} value={i + 1} disabled={!sumDigitsFit(puzzle, i + 1)}>1–{i + 1}</option>)}
    </select>
  </label>;
}

function LetterSet({ edit }: { edit: boolean }) {
  const { t } = useTranslation();
  const { rows, cols } = usePuzzleStore(s => s.grid);
  const store = usePuzzleStoreApi();
  const puzzle = usePuzzleStore(s => s.puzzle);
  const setCount = usePuzzleStore(s => s.setRuleCount);
  const letters = abcLetters(puzzle.problem, rows, cols);
  const label = t('ruleDb.abcSet');
  if (!edit) return <span className="text-sm break-all">{label} {letters}</span>;
  const limit = boardCounts.abcSize.max(Math.min(rows, cols));
  return <>
    <label className="flex items-center gap-1 text-sm">{label}
      <select className="input-office max-w-36" value={letters.length}
        onChange={event => setCount('abcSize', Number(event.target.value))}>
        {!letters && <option disabled value={0}>—</option>}
        {Array.from(alphabet.slice(0, limit), (_, i) => {
          const values = alphabet.slice(0, i + 1);
          return <option key={values} value={values.length} disabled={!abcFits(puzzle, values)}>{values}</option>;
        })}
      </select>
    </label>
    <LineHint store={store} reading="first-letter" letters={letters} />
  </>;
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
  const divisionMode = division === 'sign' ? 'room-sign' : division === 'letter' ? 'room-letter' : division === 'elbow' ? 'bend' :
    isPiece(division) ? 'piece' : division === 'compass' || division === 'lengths' ? division : undefined;
  const entry = usePuzzleStore(s => entryProfile(s.currentSchemaId));
  const rim = entryRim(entry);
  const clue = usePuzzleStore(s => fillProfile(s.currentSchemaId)?.clue);
  const edit = usePuzzleStore(s => s.activeLayer === 'problem' && !s.isPlayerMode);
  const curve = usePuzzleStore(s => s.currentSchemaId === 'curvedata');
  const balloon = usePuzzleStore(s => s.currentSchemaId === 'balloon');
  const floors = usePuzzleStore(s => s.currentSchemaId === 'bdwalk');
  const outside = edit && fillOutside(clue);
  const placement = fillPlacement(clue);
  const shading = usePuzzleStore(s => givenShading(s.currentSchemaId));

  // Filter out info modes for display (they're not primary input modes)
  const displayModes = outside === 'outside-runs' || outside === 'stream-runs' ? [] : modes.filter(mode => !mode.startsWith('info-'));
  const infoModes = modes.filter(mode => mode.startsWith('info-'));

  return (
    <div className="flex flex-wrap items-center gap-2">
      {/* Primary input mode buttons */}
      <div className="flex flex-wrap items-center gap-1">
        {displayModes.includes('intersection-0') && <span className="text-xs mr-1 max-[364px]:sr-only">{t('ruleDb.tool.vertex-side-count')}</span>}
        {displayModes.map((mode) => {
          if (mode === 'ship-any') {
            const parts = shipParts.filter(p => p.mode !== 'ship-water');
            const selected = parts.find(p => p.mode === currentMode);
            const label = t('inputMode.ship-part');
            return <label key={mode} className="flex items-center gap-1">
              {selected && <svg aria-hidden width="22" height="22">
                <BattleshipSymbol type={selected.symbol} x={11} y={11} size={22} color="#171717" rotation={0} />
              </svg>}
              <select aria-label={label} className={`input-office text-sm min-h-9 ${selected ? 'border-purple-600 text-purple-800' : ''}`}
                value={selected?.mode ?? ''} onChange={e => {
                  const part = parts.find(p => p.mode === e.target.value);
                  if (part) onModeChange(part.mode);
                }}>
                <option disabled value="">{label}</option>
                {parts.map(p => <option key={p.mode} value={p.mode}>{t('inputMode.' + p.mode)}</option>)}
              </select>
            </label>;
          }
          if (mode.startsWith('ship-') && mode !== 'ship-water') return null;
          if (mode === 'joint-A') {
            const active = jointMark(currentMode);
            return <label key={mode} className="flex items-center text-sm gap-1">{t('inputMode.jointLetter')}
              <select className={`input-office min-w-16 min-h-9 ${active?.index ? 'border-purple-600 text-purple-800' : ''}`}
                value={active?.index ? active.mode : ''} onChange={e => {
                  const letter = jointMark(e.target.value);
                  if (letter?.index) onModeChange(letter.mode);
                }}>
                <option disabled value="">A–Z</option>
                {joints.slice(1).map(({ mode, label }) => <option key={mode} value={mode}>{label}</option>)}
              </select>
            </label>;
          }
          if (jointMark(mode)?.index) return null;
          const tile = tileLabels.get(mode);
          if (tile) {
            const selected = currentMode === mode;
            return <button key={mode} type="button" aria-label={t(tile)} title={t(tile)}
              className={`inline-flex items-center justify-center gap-1 min-h-9 min-w-10 px-2 rounded-sm border text-xs ${selected
                ? 'bg-purple-600 text-white border-purple-600'
                : 'bg-white border-office-border hover:bg-office-ribbon-hover'}`}
              aria-pressed={selected} onClick={() => onModeChange(mode)}>
              <svg aria-hidden width="19" height="19" viewBox="0 0 20 20">
                <rect x="1" y="1" width="18" height="18" fill="white" stroke="#777" />
                {tileGlyph(mode, { x: 10, y: 10, size: 18, color: '#18181b' })}
              </svg>
              <span className="max-[640px]:sr-only">{t(tile)}</span>
            </button>;
          }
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
          const label = clue === 'fleet' && mode === 'shade' ? 'ship-cell' :
            clue === 'pillars' && mode === 'line' ? 'futon' :
            clue === 'pillars' && mode === 'shade' ? 'passage' :
            mode === 'number' && entry === 'directions' ? 'room-arrow' :
            mode === 'number' && entry === 'signs' ? 'room-sign' :
            mode === 'number' && entry === 'abc' ? 'abc-letter' :
            mode === 'number' && divisionMode ? divisionMode : mode === 'shade' && placement ? placement : mode === 'empty' && shading === 'unused' ? 'unused' : mode;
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
              {label === 'tree-clue' ? <TreePineIcon size={15} color="currentColor" /> :
                markIcons.has(label) ? <span aria-hidden>{markIcons.get(label)}</span>
                : label === 'guide-question' ? null : IconComponent ? <IconComponent size={14} /> : <span aria-hidden>?</span>}
              <span>{t(`inputMode.${label}`)}</span>
            </button>
          );
        })}
      </div>

      {rim === 'sum-runs' && <SumDigits edit={edit} />}
      {rim === 'first-letter' ? <LetterSet edit={edit} /> : edit && rim && <LineHint store={store} reading={rim} />}
      {outside === 'line-count' && <LineHint store={store} reading={outside} countLabel={t('fill.' + clue)} />}
      {outside === 'stream-runs' && <LineHint store={store} reading={outside} countLabel={t('fill.runs')} />}
      {outside === 'outside-runs' && <LineHint store={store} runs />}
      {(clue === 'park' || clue === 'fleet') && <PieceList edit={edit} />}
      {curve && <CurveList edit={edit} />}
      {balloon && <SeparateString edit={edit} />}
      {floors && <FloorLimit edit={edit} />}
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
