import { isMovePattern } from '../rule-kit/shared/moves';
import { useInputs } from './shared/context';
import { InputPalette } from './shared/InputPalette';
import { useRelationKeys } from './useRelationKeys';
import { ArrowBSymbol } from '../components/canvas/symbols/ArrowSymbols';
import { SegmentLegend } from '../components/panels/properties/SegmentEntry';
import { distanceCityCount } from '../constraints/helpers/stationDistances';
import { BoundaryRunTools } from './BoundaryRunTools';
import { guideLines } from './guideLines';
import type { ja } from '../i18n/locales/ja';
import type { en } from '../i18n/locales/en';
import { isIllustrated } from '../constraints/helpers/illustratedLists';
import { ClueSheets } from './ClueSheets';
import { PiecePalette, PieceStrip } from './PieceStrip';
import { neededDigit, usesWhiteDigits } from '../constraints/helpers/whiteDigits.js';
import { letterSet, requiredLetters } from '../constraints/helpers/cellLetters.js';
import { boardLists, readListInput, type BoardList } from '../constraints/helpers/boardLists';
import { boardCounts, countKeys, type BoardCount } from '../constraints/helpers/boardCounts';
import { CellSymbolTools } from './CellSymbolTools';
import { IncompleteRoomBoundary, RoomDigitOverflow } from '../rule-kit/rooms';
import { RunCluePanel } from '../components/panels/properties/RunCluePanel';
import { answerTools, clueLabel } from '../rule-kit/answerControls';
import { NumberInputPanel } from '../components/panels/properties/NumberInputPanel';
import { AreaArrowTools } from './AreaArrowTools';
import { boundaryChoices, type BoundaryClue } from '../types/boundaryClue.js';
import { boundaryAppearance } from '../rule-kit/edgeClues';
import { PerimeterTools } from './PerimeterTools';
import { hasCellClues } from '../constraints/helpers/runValues';
import { VertexTools } from './VertexTools';
import { interiorMark, vertexSymbol, type VertexClue } from '../utils/vertexClueSymbols';
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { tileGlyph } from '../components/canvas/symbols/GeometrySymbols';
import { Check, Circle, Sailboat, Square, Star, Tent, X } from 'lucide-react';
import type { ProgramSession } from '../rule-kit/session';
import type { RuleLanguage } from '../rule-kit/catalog';
import type { CheckMode } from '../rule-kit/programCheck';
import { hasProgramCheck } from '../rule-kit/programProvider';
import { assessProgram } from '../rule-kit/diagnostics/assess';
import { relatedRules } from '../rule-kit/diagnostics/guide';
import { relationProfile } from '../rule-kit/diagnostics/profiles';
import { violationProfile } from '../rule-kit/programViolations';
import { FeedbackContext, type CheckFeedback } from '../rule-kit/feedbackContext';
import { clueText, fixedAppearance, type FixedClue } from '../rule-kit/boardPlan';
import { resolveCellSelection } from '../utils/cellSelection';
import { sameSolverInput } from '../store/slices/solverSlice';

type Props = { session: ProgramSession };

export function ProgramFeedback({ children }: { children: ReactNode }) {
  const [issue, setIssue] = useState<CheckFeedback>();
  const guide = useRef<HTMLDetailsElement>(null);
  const value = useMemo(() => ({ issue, setIssue, guide }), [issue]);
  return <FeedbackContext.Provider value={value}>{children}</FeedbackContext.Provider>;
}

function useFeedback({ text, program }: ProgramSession, language: string) {
  const feedback = useContext(FeedbackContext);
  const issue = feedback?.issue?.program === program ? feedback.issue : undefined;
  const lang: RuleLanguage = (language.startsWith('ja') && text.ja.length) || !text.en.length ? 'ja' : 'en';
  const related = issue && text === program.doc ? relatedRules(program.doc, lang, issue) : [];
  return { ...feedback, issue, related, lang };
}

function showRule(guide: HTMLDetailsElement | null) {
  if (!guide) return;
  guide.open = true;
  const summary = guide.querySelector('summary');
  const mark = guide.querySelector('mark');
  summary?.focus({ preventScroll: true });
  if (mark && summary) {
    guide.scrollTop = 0;
    const offset = mark.getBoundingClientRect().top - summary.getBoundingClientRect().bottom;
    if (mark.getBoundingClientRect().bottom > guide.getBoundingClientRect().bottom)
      guide.scrollTop = Math.max(0, offset - 4);
  }
}

export function ProgramGuide({ session }: Props) {
  const { i18n, t } = useTranslation();
  const { lang, related, guide, issue, setIssue } = useFeedback(session, i18n.language);
  return <details ref={guide} className="manual-review" onKeyDown={event => {
    if (event.key !== 'Escape' || !issue) return;
    event.preventDefault();
    event.currentTarget.open = false;
    event.currentTarget.querySelector('summary')?.focus();
    setIssue?.(undefined);
  }}>
    <summary>{t('ruleDb.directRules')}<span>{related.length
      ? t(related.length === 1 ? 'ruleDb.relatedRule' : 'ruleDb.relatedRules') + ' ' + related.join(', ')
      : t('ruleDb.directStatus')}</span></summary>
    <ol lang={lang}>{guideLines(session, lang).map(({ text, numbers, refs }) =>
      <li key={numbers[0]} value={numbers[0]} data-lines={numbers.join(' ')} data-refs={refs.join(' ') || undefined}>
        {numbers.some(n => related.includes(n)) ? <mark>{text}</mark> : text}
      </li>)}</ol>
  </details>;
}

function selectVertex(store: ProgramSession['store'], clue: VertexClue) {
  const state = store.getState();
  state.setToolSettings({ color: '#000000', overrideSymbolType: vertexSymbol(clue),
    symbolGridPoints: ['vertex'], symbolRotation: 0, symbolSize: 'large' });
  state.setTool('symbol-circle', 'symbol');
}

function selectFixed(store: ProgramSession['store'], clue: FixedClue) {
  const { color, symbolType } = fixedAppearance(clue);
  const state = store.getState();
  state.setToolSettings({ color, ...(state.workspaceBackground && { secondaryColor: color }), overrideSymbolType: symbolType, symbolGridPoints: ['cell'],
    surfaceTarget: 'cell', symbolRotation: 0, symbolSize: 'large' });
  if (symbolType) state.setTool('symbol-circle', 'symbol');
  else state.setTool('surface-fill', 'surface');
}

function HintCounts({ entries }: { entries: readonly string[] }) {
  const counts = new Map<string, number>();
  for (const clue of entries) counts.set(clue, (counts.get(clue) ?? 0) + 1);
  return <span className="inline-flex max-w-full flex-wrap justify-center gap-1" data-hint-counts="">
    {[...counts].map(([clue, count]) =>
      <span key={clue} className="whitespace-nowrap border border-gray-300 rounded px-1" data-hint={clue}>
        <strong>{clue.split('').join('·')}</strong> × {count}
      </span>)}
  </span>;
}

function ListControl({ session, field }: Props & { field: BoardList }) {
  const { t } = useTranslation();
  const useBoard = session.store;
  const spec = boardLists[field];
  const list = useBoard(s => s.puzzle.problem.ruleParameters?.list);
  const editing = useBoard(s => s.activeLayer === 'problem' && !s.isSolving && !s.isSolverMode);
  if (field === 'segmentMasks') return editing ? null : <SegmentLegend />;
  const saved = list?.join(field === 'stationDistances' ? '\n' : ', ') ?? '';
  if (!editing && field === 'stationDistances')
    return <div data-board-list={field} className="flex min-w-0 max-w-full flex-wrap items-center justify-center gap-1">
      <span>{t(spec.summary)}</span>
      {list?.length ? list.map(line => <span className="min-w-0 break-words rounded border px-1" key={line}>{line}</span>) :
        <span>{t('ruleDb.stationBlank')}</span>}
    </div>;
  if (!editing && field === 'surrounding')
    return <span data-board-list={field} className="inline-flex min-w-0 max-w-full flex-wrap items-center justify-center gap-1">
      {t(spec.summary)}<HintCounts entries={list ?? []} />
    </span>;
  if (!editing && isIllustrated(field))
    return <span data-board-list={field} className="inline-flex min-w-0 max-w-full flex-wrap items-center justify-center gap-1">
      {t(spec.summary)}<PieceStrip field={field} list={list ?? []} />
    </span>;
  if (!editing) return <span className="min-w-0 break-words" data-board-list={field}>{t(spec.summary)} · {saved}</span>;
  // A new key restores the committed text after undo or redo. Typing a
  // partial entry never changes the board or the solver request.
  return <ListEditor key={saved} session={session} field={field} saved={saved} />;
}

function ListEditor({ session, field, saved }: Props & { field: BoardList; saved: string }) {
  const { t } = useTranslation();
  const spec = boardLists[field];
  const [draft, setDraft] = useState(saved);
  const [invalid, setInvalid] = useState(false);
  const useBoard = session.store;
  const area = useBoard(s => s.grid.rows * s.grid.cols);
  const preview = isIllustrated(field) && draft.trim()
    ? draft.normalize('NFKC').split(/[,、]/u).map(s => s.trim().toUpperCase()) : [];
  const stations = useBoard(s => field === 'stationDistances' ?
    Object.keys(s.puzzle.problem.symbols).length : 0);
  const distances = field === 'stationDistances' ? readListInput(field, draft, area) : undefined;
  const cities = distances && distanceCityCount(distances);
  const counts = field === 'surrounding' ? readListInput(field, draft, area) : undefined;
  const sites = useBoard(s => session.plan.ring === 'assigned-runs' ? Object.keys(s.puzzle.problem.surfaces).length : undefined);
  return <form data-board-list={field} className="flex min-w-0 max-w-full flex-wrap items-center justify-center gap-1"
    onSubmit={e => {
      e.preventDefault();
      const { grid, setRuleList } = session.store.getState();
      const entries = readListInput(field, draft, grid.rows * grid.cols);
      if (!entries || !setRuleList(entries)) return setInvalid(true);
      setInvalid(false);
      setDraft(entries.join(field === 'stationDistances' ? '\n' : ', '));
    }}>
    <label className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-1">{t(spec.input)}
      {field === 'stationDistances'
        ? <textarea rows={3} className="input-office w-60 min-w-0 max-w-full" placeholder={t('ruleDb.stationExample')}
          value={draft} aria-invalid={invalid} onKeyDown={e => e.stopPropagation()}
          onChange={e => { setInvalid(false); setDraft(e.target.value); }} />
        : <input className="input-office w-48 min-w-0 max-w-full" placeholder={field === 'surrounding' ? t('ruleDb.listedExample') : undefined}
        value={draft} aria-invalid={invalid}
        onKeyDown={e => e.stopPropagation()}
        onChange={e => { setInvalid(false); setDraft(e.target.value); }} />}
    </label>
    {cities !== undefined && stations < Math.max(2, cities) && <span role="status">
      {t('ruleDb.stationBalance', { stations, cities, needed: Math.max(2, cities) })}
    </span>}
    <button type="submit" className="btn-office" disabled={saved === draft}>{t('ruleDb.applyList')}</button>
    {counts && <HintCounts entries={counts} />}
    {counts && sites !== undefined && counts.length !== sites &&
      <span role="status">{t('ruleDb.hintBalance', { sites, entries: counts.length })}</span>}
    {isIllustrated(field) && <>
      <PiecePalette field={field} label={t(field === 'dotPatterns' ? 'ruleDb.dotAdd' : 'ruleDb.pieceAdd')}
        used={field === 'dotPatterns' ? preview : undefined} onAdd={name => {
          setInvalid(false);
          setDraft(d => d && !/[,，、]\s*$/u.test(d) ? d + ', ' + name : d + name);
        }} />
      <PieceStrip field={field} list={preview} />
    </>}
    {invalid && <span role="alert">{t(spec.error)}</span>}
  </form>;
}

function CountControl({ session, field }: Props & { field: BoardCount }) {
  const { t } = useTranslation();
  const useBoard = session.store;
  const spec = field === 'clusterSize' && session.plan.answer === 'shade'
    ? { ...boardCounts[field], input: 'ruleDb.shadeSize', summary: 'ruleDb.shadeQuota' }
    : boardCounts[field];
  const value = useBoard(s => s.puzzle.problem.ruleParameters?.[field] ?? spec.initial);
  const max = useBoard(s => spec.max(s.grid.rows * s.grid.cols));
  const editing = useBoard(s => s.activeLayer === 'problem');
  const white = usesWhiteDigits(field);
  const minimum = useBoard(s => !white && field !== 'lineLetters' ? spec.min : Object.values(s.puzzle.problem.numbers)
    .reduce<number>((n, clue) => Math.max(n, white ? neededDigit(clue.value) : requiredLetters(clue.value)), spec.min));
  const affected = useBoard(s => (white || field === 'lineDigits' || field === 'lineLetters') &&
    Object.values(s.puzzle.answer.numbers).some(n =>
      (field === 'lineLetters' ? requiredLetters(n.value) : Number(n.value)) > minimum));
  if (!editing) return <span>{t(spec.summary, { count: value, letters: letterSet(value) })}</span>;
  return <label className="inline-flex flex-wrap items-center gap-1">{t(spec.input)}
    <select className="input-office" aria-label={t(spec.input)} value={value}
      onChange={e => useBoard.getState().setRuleCount(field, Number(e.target.value))}>
      {Array.from({ length: max - spec.min + 1 }, (_, i) =>
        <option key={i} value={i + spec.min} disabled={i + spec.min < minimum}>
          {field === 'lineLetters' ? letterSet(i + spec.min) : i + spec.min}
        </option>)}
    </select>
    {minimum > spec.min && <span className="text-xs">{t(white ? 'ruleDb.circleDigitsUsed' : 'ruleDb.lettersUsed')}</span>}
    {affected && <span className="text-xs">{t(white ? 'ruleDb.whiteChange' : field === 'lineLetters' ? 'ruleDb.lettersChange' : 'ruleDb.rangeChange')}</span>}
  </label>;
}

function borderSettings(clue?: BoundaryClue) {
  const { style, thickness, color } = boundaryAppearance(clue);
  return { boundaryClue: clue, lineStyle: style, lineThickness: thickness, color, ...(clue && { secondaryColor: color }) };
}

function ClueTools({ session }: Props) {
  const { t } = useTranslation();
  const { store: useBoard, plan } = session;
  const cursor = useBoard(s => s.numberSelection);
  const route = useBoard(s => plan.symbolReading === 'bend-arrows' && s.puzzle.problem.ruleParameters?.shape === 'l-route');
  const number = useBoard(s => s.toolSettings.currentTool === 'number-normal') && !route;
  const corner = useBoard(s => s.toolSettings.numberPosition === 'corner');
  const sight = plan.numeric?.sight && number && corner;
  const guideTool = plan.guide === 'thermo' ? 'special-thermo' : 'special-path';
  const guiding = useBoard(s => s.toolSettings.currentTool === guideTool);
  const outlining = useBoard(s => s.toolSettings.currentTool === 'special-cage');
  const boundaryClues = useMemo(() => boundaryChoices(plan.pairMode), [plan.pairMode]);
  const boundary = useBoard(s => s.toolSettings.boundaryClue);
  const edge = useBoard(s => s.toolSettings.currentTool === 'edge-normal');
  const palette = plan.fixed;
  const chosen = useBoard(s => {
    const { currentTool, overrideSymbolType, color } = s.toolSettings;
    return palette.find(clue => {
      const style = fixedAppearance(clue);
      return style.symbolType ? currentTool === 'symbol-circle' && overrideSymbolType === style.symbolType :
        currentTool === 'surface-fill' && color === style.color;
    });
  });
  useEffect(() => {
    const state = useBoard.getState();
    if (state.activeLayer !== 'problem') return;
    // Kit remembers each layer's tool. Restore the clue appearance as well
    // when returning from an answer or a solver preview.
    const { currentTool, overrideSymbolType } = state.toolSettings;
    const fixed = palette.filter(c => fixedAppearance(c).symbolType
      ? currentTool === 'symbol-circle' : currentTool === 'surface-fill');
    if (plan.vertices.length && currentTool === 'symbol-circle' &&
        (!fixed.length || plan.vertices.some(v => vertexSymbol(v) === overrideSymbolType))) {
      selectVertex(useBoard, plan.vertices.find(v => vertexSymbol(v) === overrideSymbolType) ?? plan.vertices[0]);
    } else if (plan.typedEdges && currentTool === 'edge-normal') {
      const saved = boundaryClues.find(clue => clue === state.toolSettings.boundaryClue);
      state.setToolSettings({ ...borderSettings(saved ?? boundaryClues[0]), lineGridPoints: ['vertex'] });
    } else if (fixed.length) {
      selectFixed(useBoard, fixed.find(c => fixedAppearance(c).symbolType === overrideSymbolType) ?? fixed[0]);
    } else if (plan.region || palette.length) {
      state.setToolSettings({ color: '#000000', lineThickness: 'normal', lineGridPoints: ['vertex'] });
    }
  }, [plan, palette, boundaryClues, useBoard]);

  function drawBorders(clue?: BoundaryClue) {
    const state = useBoard.getState();
    state.setToolSettings({ ...borderSettings(clue), lineGridPoints: ['vertex'] });
    state.setTool('edge-normal', 'edge');
  }
  function select() {
    const state = useBoard.getState();
    state.setToolSettings({ color: '#000000', numberPosition: 'center', numberInputMode: 'number' });
    state.setTool('number-normal', 'number');
  }
  function selectSight() {
    const state = useBoard.getState();
    state.setToolSettings({ color: '#000000', numberPosition: 'corner', cornerIndex: 1, numberInputMode: 'number' });
    state.setTool('number-normal', 'number');
  }
  function place(mark: string) {
    const state = useBoard.getState();
    const selection = resolveCellSelection(state, state.numberSelection);
    const value = clueText(mark);
    if (!value || !selection || state.activeLayer !== 'problem') return;
    const { cellId } = selection;
    const matches = Object.entries(state.puzzle.problem.numbers).filter(([, n]) => n.cellId === cellId && n.position === 'center');
    if (matches.length > 1) return;
    if (!matches.length) state.addNumber({ cellId, value, position: 'center', layer: 'problem', size: 'large', color: '#000000' });
    else if (matches[0][1].value === value) state.removeNumber(matches[0][0]);
    else state.updateNumber(matches[0][0], value);
  }
  const hint = chosen && chosen !== 'unused' && plan.numeric?.overlay ?
    chosen === 'gray' ? 'ruleDb.keepOnGray' : chosen === 'circle' ? 'ruleDb.keepInCircle' : 'ruleDb.keepPearl' :
    plan.ring === 'one-more-hint' ? 'ruleDb.chooseShape' : chosen ? 'ruleDb.pickFixed' :
    plan.guide && guiding ? 'ruleDb.drawGuide.' + plan.guide :
    plan.outlines && outlining ? plan.ring === 'printed-runs' ? 'ruleDb.platePlace' : 'ruleDb.pickOutline' :
    plan.pairMode && edge ? 'ruleDb.pickPair' :
    plan.typedEdges && edge ? 'ruleDb.pickBoundary' :
    plan.hexRooms && edge ? 'ruleDb.toggleHexBorder' :
    plan.region && edge ? 'ruleDb.pickBorder' :
    sight ? 'ruleDb.pickSight' :
    number && !plan.ring ? plan.marks.length ? 'ruleDb.pickClue' : 'ruleDb.pickNumber' :
    plan.ring === 'node-only' ? 'ruleDb.placeGroups' :
    plan.vertices.length && !number ? plan.vertices.every(interiorMark) ? 'ruleDb.pickInterior' : 'ruleDb.pickVertex' : undefined;
  return <div className="rule-board-tools" role="group" aria-label={t('ruleDb.problem')}>
    {plan.ring === 'boundary-runs' && <BoundaryRunTools session={session} />}
    {plan.typedEdges && boundaryClues.map(clue =>
      <button type="button" className="btn-office" key={clue}
        aria-pressed={edge && boundary === clue} onClick={() => drawBorders(clue)}>
        <svg width="22" height="8" aria-hidden="true">
          {clue === 'equal-dot' ? <circle cx="11" cy="4" r="3.5" fill="currentColor" /> :
            <path d="M0 4 H22" stroke="currentColor" strokeWidth={clue === 'room-wall' || clue === 'different-wall' ? 4 : 2}
              strokeDasharray={clue === 'equal-gap' ? '2 3' : clue === 'tile-seam' ? '5 3' : undefined} />}
        </svg>
        {t('ruleDb.tool.edge-' + clue)}
      </button>)}
    {plan.region && !plan.typedEdges && <button type="button" className="btn-office" aria-pressed={edge} onClick={() => drawBorders()}>
      {t('ruleDb.tool.region')}
    </button>}
    {plan.areaArrow && <AreaArrowTools session={session} />}
    {plan.guide && <button type="button" className="btn-office" aria-pressed={guiding}
      onClick={() => useBoard.getState().setTool(guideTool, 'special')}>
      {t('ruleDb.guide.' + plan.guide)}
    </button>}
    {plan.outlines && <button type="button" className="btn-office" aria-pressed={outlining}
      onClick={() => useBoard.getState().setTool('special-cage', 'special')}>
      {t(plan.ring === 'printed-runs' ? 'ruleDb.polePlate' : 'ruleDb.outline')}
    </button>}
    {hasCellClues(plan.ring) && (plan.vertices.length > 0 || plan.typedEdges || plan.region || plan.outlines || plan.guide || plan.background || plan.symbolReading) && <button type="button" className="btn-office" aria-pressed={number} onClick={select}>
      {t(plan.ring === 'printed-runs' ? 'ruleDb.plateClue' : clueLabel(plan.fold ? 'tapa:panel' : 'ring-runs', plan))}
    </button>}
    {plan.number && !route && <button type="button" className="btn-office" aria-pressed={number && !sight} onClick={select}>
      {t(clueLabel(plan.number, plan))}
    </button>}
    {plan.numeric?.sight && <button type="button" className="btn-office" aria-pressed={sight} onClick={selectSight}>
      {t('ruleDb.sightNumber')}
    </button>}
    {plan.symbolReading && <CellSymbolTools session={session} reading={plan.symbolReading} />}
    {palette.map(clue => <button key={clue} type="button" className="btn-office"
      aria-pressed={chosen === clue} onClick={() => selectFixed(useBoard, clue)}>
      {t(clue === 'wall' || plan.numeric?.clueFrame === 'piece' || plan.circleShade === 'both' || plan.numeric?.overlay === 'black' ? clueLabel(clue, plan) : plan.numeric?.overlay === 'gray' && clue === 'gray' ? 'ruleDb.grayCell' :
          plan.background === 'allowed' && clue === 'gray' ? 'ruleDb.allowedSites' :
          plan.background && clue === 'gray' ? clueLabel('tapa:grey', plan) : 'ruleDb.tool.' + clue)}
    </button>)}
    {plan.numeric?.overlay === 'black' && <span className="text-xs">{t('ruleDb.colorArea')}</span>}
    {plan.background && !plan.grids?.sheets && <span className="text-xs">{t(`ruleDb.backgroundHint.${plan.background}` satisfies keyof typeof ja & keyof typeof en)}</span>}
    {!!plan.vertices.length && <VertexTools session={session} select={clue => selectVertex(useBoard, clue)} />}
    {plan.sheets && <ClueSheets session={session} mode={plan.sheets} />}
    {plan.list && <ListControl session={session} field={plan.list} />}
    {countKeys(plan.count).map(k => <CountControl key={k} session={session} field={k} />)}
    {plan.outside && <PerimeterTools session={session} />}
    {plan.fold && <span className="text-xs">{t('ruleDb.foldEntry')}</span>}
    {plan.grids && !plan.grids.sheets && !plan.grids.transfer && <span className="text-xs">{t(plan.grids.countRows ? 'ruleDb.pairedRows' :
      plan.grids.shared === 'paired-inversion' ? 'ruleDb.oppositeGrids' :
      plan.grids.shared ? 'ruleDb.exchangeableGrids' : 'ruleDb.separateGrids')}</span>}
    {plan.ringGrid === 'torus' && <span className="text-xs">{t('ruleDb.wrapEdges')}</span>}
    {number && plan.ring === 'concentric-runs' && <span className="text-xs">{t('ruleDb.enterRings')}</span>}
    {number && hasCellClues(plan.ring) && <RunCluePanel />}
    {number && plan.number && <NumberInputPanel inline />}
    {!sight && plan.marks.map(mark => {
      const circle = mark === 'question' && plan.numeric?.clueFrame === 'circle';
      const label = circle ? t(clueLabel(mark, plan)) : undefined;
      return <button key={mark} type="button" className="btn-office" disabled={!cursor || !number}
        aria-label={label} title={label} onClick={() => place(mark)}>
        {circle ? <Circle size={15} aria-hidden /> : clueText(mark)}
      </button>;
    })}
    {hint && <span>{t(hint)}</span>}
  </div>;
}

const results = ['checking', 'noViolation', 'hasViolation', 'possible', 'conflict', 'correct', 'incorrect', 'checkError', 'incompleteBorder'] as const;
type Result = typeof results[number];

type Choice = ProgramSession['controls']['choices'][number];

function selectedAnswer(session: ProgramSession, settings: ReturnType<ProgramSession['store']['getState']>['toolSettings']) {
  return session.controls.choices.find(choice => answerTools[choice.kind][0] === settings.currentTool &&
    (choice.kind !== 'circle' || settings.overrideSymbolType === choice.settings.overrideSymbolType) &&
    (choice.kind !== 'tile' && choice.kind !== 'direction' || settings.overrideSymbolType === choice.settings.overrideSymbolType &&
      settings.symbolRotation === choice.settings.symbolRotation) &&
    (!session.plan.valueReading || choice.kind !== 'shade' || settings.color === choice.settings.color));
}

function chooseAnswer(store: ProgramSession['store'], choice: Choice) {
  const state = store.getState();
  if (state.activeLayer !== 'answer') return;
  const [tool, category] = answerTools[choice.kind];
  state.setToolSettings(choice.settings);
  state.setTool(tool, category);
}

function AnswerTools({ session }: Props) {
  const inputs = useInputs();
  const { t, i18n } = useTranslation();
  const { store: useBoard, program } = session;
  const { issue, setIssue, guide, related } = useFeedback(session, i18n.language);
  const reasons = useMemo(() => violationProfile(program)?.refs ?? relationProfile(program)?.rules, [program]);
  const lastButton = useRef<HTMLButtonElement | null>(null);
  const { choices } = session.controls;
  const current = useBoard(s => selectedAnswer(session, s.toolSettings));
  const [feedback, setMessage] = useState<Result | RoomDigitOverflow>();
  const message = feedback instanceof RoomDigitOverflow ? 'checkError' : feedback;
  const panel = useRef<HTMLDivElement>(null);
  // The verdict follows the buttons. Reveal it inside the tool pane,
  // without scrolling the workspace or moving keyboard focus.
  useLayoutEffect(() => {
    const tools = panel.current;
    if (tools && message && message !== 'checking' && tools.scrollHeight > tools.clientHeight)
      tools.scrollTop = tools.scrollHeight;
  }, [message, issue]);
  const pending = useRef<AbortController | null>(null);
  const { hint } = current ?? choices[0];
  const messages = new Set(choices.map(choice => choice.hint));
  if (reasons) for (const reason of reasons.keys()) messages.add('ruleDb.violation.' + reason);
  for (const result of results) {
    if ((result === 'noViolation' || result === 'hasViolation') && !hasProgramCheck(program)) continue;
    if (result !== 'incompleteBorder' || session.plan.region) messages.add('ruleDb.' + result);
  }
  useEffect(() => {
    if (!session.plan.shared) chooseAnswer(useBoard, selectedAnswer(session, useBoard.getState().toolSettings) ?? choices[0]);
  }, [useBoard, session, choices]);
  useLayoutEffect(() => {
    // React may reuse the tools for another example. Clear the verdict as
    // well as its optional marks before the replacement board is painted.
    const clear = () => {
      pending.current?.abort();
      pending.current = null;
      setIssue?.(undefined);
      setMessage(undefined);
    };
    const unsubscribe = useBoard.subscribe((next, last) => {
      if (next.puzzle.answer === last.puzzle.answer && sameSolverInput(next, last) &&
          next.activeLayer === last.activeLayer && !next.isSolverMode && !next.isSolving) return;
      clear();
    });
    return () => { unsubscribe(); clear(); };
  }, [useBoard, program, setIssue]);

  async function check(op: CheckMode, button: HTMLButtonElement) {
    lastButton.current = button;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setIssue?.(undefined);
    setMessage('checking');
    try {
      const state = useBoard.getState();
      const { ok, detail, partial } = await assessProgram(program, state, op, controller.signal, !!setIssue);
      if (controller.signal.aborted) return;
      if (partial) {
        setMessage(partial === 'clear' ? 'noViolation' : 'hasViolation');
        return;
      }
      setMessage(op === 'check' ? (ok ? 'possible' : 'conflict') : (ok ? 'correct' : 'incorrect'));
      if (!ok && detail && setIssue) {
        const violation = await detail;
        if (!violation || controller.signal.aborted) return;
        const { grid, puzzle, topology, useTopology } = state;
        setIssue({ ...violation, program, source: { grid, puzzle, topology, useTopology } });
      }
    } catch (error) {
      if (!controller.signal.aborted) setMessage(error instanceof RoomDigitOverflow ? error :
        error instanceof IncompleteRoomBoundary ? 'incompleteBorder' : 'checkError');
    } finally {
      if (controller === pending.current) pending.current = null;
    }
  }

  const label = feedback instanceof RoomDigitOverflow ? t(feedback.messageKey, feedback.values) :
    t(issue ? 'ruleDb.violation.' + issue.reason : message ? 'ruleDb.' + message :
      session.plan.shared ? (session.plan.shared.topology === 'octovertex' ? 'ruleDb.sharedVertexMoves' :
        session.plan.shared.vertexSegments ? 'ruleDb.sharedVertexSegments' :
        session.plan.shared.topology === 'hexo' && inputs?.layer === 'line' ? 'ruleDb.sharedHexLines' :
        session.plan.shared.topology === 'pairs' && inputs?.layer === 'line' ? 'ruleDb.sharedPointLines' :
        isMovePattern(session.plan.shared.topology) ? 'ruleDb.sharedMoves' :
        session.plan.answer === 'path' ? 'ruleDb.sharedEdges' :
        session.plan.answer === 'vertexMark' ? 'ruleDb.markVertex' : 'ruleDb.sharedCells') : hint);
  return <div ref={panel} className="rule-board-tools" role="group" aria-label={t('ruleDb.answer')}>
    {session.plan.ring === 'one-more-hint' && <span>{t('ruleDb.inferHint')}</span>}
    {session.plan.sheets && <ClueSheets session={session} mode={session.plan.sheets} />}
    {session.plan.list && <ListControl session={session} field={session.plan.list} />}
    {countKeys(session.plan.count).map(k => <CountControl key={k} session={session} field={k} />)}
    {session.plan.shared ? <InputPalette /> : choices.map(choice => choice.kind === 'number'
      ? <NumberInputPanel inline key={choice.label} />
      : <button type="button" key={choice.label} className="btn-office"
        aria-pressed={current === choice} onClick={() => chooseAnswer(useBoard, choice)}>
        {choice.kind === 'tile' && <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
          <rect x="1" y="1" width="18" height="18" fill="#fff" stroke="#777" />
          {tileGlyph(choice.settings.overrideSymbolType!, { x: 10, y: 10, size: 18, color: '#1155aa' })}
        </svg>}
        {choice.kind === 'direction' && <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
          <ArrowBSymbol x={12} y={12} size={22} color="currentColor" rotation={choice.settings.symbolRotation ?? 0} />
        </svg>}
        {choice.kind === 'square' && <Square size={13} fill="#171717" />}
        {choice.kind === 'circle' && <Circle size={14} stroke="#171717"
          fill={choice.settings.overrideSymbolType === 'circle-filled' ? '#171717' : '#ffffff'} />}
        {choice.kind === 'star' && <Star size={14} fill="currentColor" />}
        {choice.kind === 'cross' && <X size={14} />}
        {choice.kind === 'shade' && session.plan.pointCells && (session.plan.pointCells === 'tent' ?
          <Tent size={15} /> : session.plan.pointCells === 'boat' ? <Sailboat size={15} /> :
          <Circle size={13} fill="currentColor" />)}
        {choice.kind === 'shade' && !session.plan.pointCells && <Square size={13} fill={session.plan.valueReading ? choice.settings.color : 'currentColor'} />}
        {choice.kind === 'dot' && (session.plan.pointCells ? <Circle size={12} /> : <Circle size={7} fill="currentColor" />)}
        {t(choice.label)}
      </button>)}
    <button type="button" className="btn-office" disabled={message === 'checking'} onClick={event => void check('check', event.currentTarget)}>
      {t('ruleDb.partial')}
    </button>
    <button type="button" className="btn-office-primary" disabled={message === 'checking'} onClick={event => void check('judge', event.currentTarget)}>
      <Check size={14} />{t('ruleDb.submit')}
    </button>
    {session.plan.fold && <span className="text-xs">{t('ruleDb.foldAnswer')}</span>}
    {session.plan.grids && !session.plan.grids.sheets && <span className="text-xs">{t(session.plan.grids.transfer
      ? `ruleDb.backgroundHint.${session.plan.grids.transfer}` : session.plan.grids.countRows ? 'ruleDb.pairedRows' :
      session.plan.grids.shared === 'paired-inversion' ? 'ruleDb.oppositeGrids' :
      session.plan.grids.shared ? 'ruleDb.exchangeableGrids' : 'ruleDb.separateGrids')}</span>}
    {session.plan.ringGrid === 'torus' && <span className="text-xs">{t('ruleDb.wrapEdges')}</span>}
    {session.plan.ring === 'concentric-runs' && <span className="text-xs">{t('ruleDb.twoRings')}</span>}
    {session.plan.optionalLines && <span className="text-xs">{t('ruleDb.optionalLines')}</span>}
    <div className="rule-answer-feedback">
      {Array.from(messages, key => <span key={key} aria-hidden="true" data-measure={t(key)} />)}
      <span role="status" aria-live="polite" data-result={message}>{related.length && guide
        ? <button type="button" aria-label={label + ' ' + t('ruleDb.directRules')}
          onClick={() => showRule(guide.current)}>{label}</button>
        : label}</span>
      {reasons && <button className="rule-dismiss" type="button"
        aria-label={t('ruleDb.dismissReason')} title={t('ruleDb.dismissReason')}
        style={{ visibility: issue ? 'visible' : 'hidden' }} onClick={() => {
          if (guide?.current) guide.current.open = false;
          setIssue?.(undefined);
          lastButton.current?.focus();
        }}><X size={16} aria-hidden="true" /></button>}
    </div>
  </div>;
}

export function ProgramTools({ session }: Props) {
  useRelationKeys(session);
  const { t } = useTranslation();
  const useBoard = session.store;
  const layer = useBoard(state => state.activeLayer);
  const available = useBoard(s => s.currentSchemaId === null);
  const preview = useBoard(s => s.isSolverMode || s.isSolving);
  if (!available) return null;
  if (session.plan.shared && (layer === 'problem' || preview))
    return <div className="rule-board-tools"><InputPalette /></div>;
  if (preview && session.plan.sheets)
    return <div className="rule-board-tools"><ClueSheets session={session} mode={session.plan.sheets} /></div>;
  if (preview) return session.plan.list && (session.plan.list === 'segmentMasks' || session.plan.list === 'surrounding' || session.plan.list === 'stationDistances' || isIllustrated(session.plan.list))
    ? <div className="rule-board-tools"><ListControl session={session} field={session.plan.list} /></div>
    : null;
  if (layer === 'problem') return <ClueTools session={session} />;
  if (layer === 'answer') return <AnswerTools session={session} />;
  return <span>{t('ruleDb.restore')}</span>;
}
