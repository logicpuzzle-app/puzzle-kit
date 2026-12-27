import { readCount } from '../../../constraints/helpers/boardCounts';
import { letterSet } from '../../../constraints/helpers/cellLetters';
import { usesWallDigits, wallDigitMax } from '../../../constraints/helpers/wallColors';
import { RunCluePanel } from './RunCluePanel';
import { pipeTypes } from '../../../constraints/helpers/wallPipes';
import { isArrowPuzzle } from '../../../constraints/schemas/arrowClues';
import { hasArrowPad, writeCountArrow } from '../../../hooks/countArrowInput';
import { isPiece } from '../../../constraints/schemas/divisions';
import { DivisionInput } from './DivisionInput';
import { elbowArrows, unusedSquare } from '../../../constraints/helpers/divisionClues';
import { divisionProfile, numberedLineProfile, answerKeypad, entryProfile, clueKeypad, answerDigits, freeDrawing, usesRingClues, outsideKind } from '../../../constraints/inputProfile';
import { KakuroCluePanel } from './KakuroCluePanel';
import { isKakuroClueInput } from '../../../utils/kakuro';
/**
 * NumberInputPanel - Numeric/Alphabet keypad for entering numbers or letters in cells
 *
 * Used in constraint mode when 'number' input mode is active.
 * Allows clicking on number/letter buttons to input into the selected cell.
 * Supports multi-digit numbers by appending digits.
 * Supports alphabet input (A-Z) with toggle between number and alphabet mode.
 *
 * Digit limit is based on puzzle type and grid size:
 * - Yajilin (direc mode): Based on max dimension / 2 (arrow counts cells in one direction)
 *   - max dimension <= 20: 1 digit
 *   - max dimension <= 200: 2 digits
 *   - max dimension <= 2000: 3 digits
 * - Other puzzles (nurikabe, etc.): Based on total cells
 *   - cells < 300: 2 digits
 *   - cells < 3000: 3 digits
 *   - cells >= 3000: 4 digits
 */

import { Circle, Delete, Eraser, Square } from 'lucide-react';
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { usePuzzleStore } from '../../../store/puzzleStoreContext';
import { constraintCatalog } from '../../../constraints/ConstraintCatalog';
import { getAutoModeConfig } from '../../../constraints/inputModeMapping';
import { toDataLayer } from '../../../types';
import { getEditableDataLayer } from '../../../utils/editPolicy';
import { toPenpaDirection } from '../../../utils/directionalClue';
import { entryMax } from '../../../constraints/helpers/entryClues';
import { eraseFloor, lifts, stopClue, stops, toggleStop } from '../../../constraints/helpers/floorMarks';
import { eraseMirrorDigit, mirrorClue, mirrorTypes, setMirror } from '../../../constraints/helpers/reflectClues';
import { eraseGateDigit, gateClue, gateMarks, markGate } from '../../../constraints/helpers/gateMarks';
import { SlalomMark } from '../../canvas/SlalomMark';
import { ReflectMark } from '../../canvas/ReflectMark';
import { inputDomain, nextDigit } from '../../../constraints/helpers/numberDomain';
import { appendDigit, getMaxDigitsForGrid } from '../../../hooks/keyboardUtils';
import { useCellFinder } from '../../../hooks/useCellFinder';
import { SegmentedToggle } from '../../common';
import {
  findDirectionalNumberByCellId,
  findNumberEntry,
  isNumericString,
  limitNumericString,
} from '../../../utils/numberEntries';

// Input mode type: number, alphabet, hiragana, or custom
type InputPanelMode = 'number' | 'alphabet' | 'hiragana' | 'custom';

type NumberInputPanelProps = {
  inline?: boolean;
  docked?: boolean;
  onLayoutChange?: (height: number) => void;
};

export const NumberInputPanel: React.FC<NumberInputPanelProps> = props => {
  const { toolSettings, activeLayer, isPlayerMode, currentSchemaId, showConstraintLayer } = usePuzzleStore();
  if (showConstraintLayer && getEditableDataLayer(activeLayer, isPlayerMode) === 'problem' &&
      (usesRingClues(currentSchemaId) || outsideKind(currentSchemaId) === 'outside-runs')) return <RunCluePanel {...props} />;
  return isKakuroClueInput(toolSettings.currentTool, getEditableDataLayer(activeLayer, isPlayerMode), currentSchemaId, showConstraintLayer)
    ? <KakuroCluePanel {...props} /> : <NumericInputPanel {...props} />;
};

const NumericInputPanel: React.FC<NumberInputPanelProps> = ({ onLayoutChange, inline, docked }) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const { t } = useTranslation();
  const [customInput, setCustomInput] = useState('');
  const state = usePuzzleStore();
  const {
    numberSelection,
    puzzle,
    activeLayer,
    isPlayerMode,
    addNumber,
    updateNumber,
    removeNumber,
    addDirectionalClue,
    toolSettings,
    setToolSettings,
    setNumberSelection,
    grid,
    currentSchemaId,
    workspaceNumbers, workspaceSymbolReading,
    workspaceRing,
    topology,
    useTopology,
    currentInputMode,
    showConstraintLayer,
  } = state;
  const { resolveSelection, moveSelection } = useCellFinder();

  const currentSchema = currentSchemaId ? constraintCatalog.getSchema(currentSchemaId) : null;
  const isPaintSchema = freeDrawing(currentSchemaId);
  const isConstraintEnabled = showConstraintLayer && currentSchemaId !== null;
  const editableLayer = getEditableDataLayer(activeLayer, isPlayerMode);
  const effectiveLayer = editableLayer ?? activeLayer;
  const isEditMode = editableLayer === 'problem';
  const autoConfig = getAutoModeConfig(currentSchema, isEditMode);
  const isAutoNumberMode = currentInputMode === 'auto' &&
    (autoConfig.type === 'number' || autoConfig.type === 'direc' || autoConfig.type === 'border-number');
  const isConstraintNumberInput = !isPaintSchema && Boolean(editableLayer) && isConstraintEnabled && (
    currentInputMode === 'direc' ||
    currentInputMode === 'number' ||
    currentInputMode === 'number-' ||
    isAutoNumberMode
  );

  // Directional clue rendering for constraint number input (align with keyboard input)
  const arrows = isEditMode && hasArrowPad(currentSchemaId);
  const fillInput = isEditMode && clueKeypad(currentSchemaId);
  const isDirectionalMode = !answerKeypad(currentSchemaId) && !fillInput &&
    (toolSettings.currentTool === 'number-directional' || isConstraintNumberInput);
  const allowUnknown = !isDirectionalMode || (isEditMode && isConstraintNumberInput &&
    currentSchema?.problem.some(rule => rule.states?.includes('?')));

  const dataLayer = editableLayer ?? toDataLayer(effectiveLayer);

  const isDirecType = currentInputMode === 'direc' ||
    (currentInputMode === 'auto' && autoConfig.type === 'direc');
  const maxDigits = (editableLayer === 'answer' ? answerDigits(currentSchemaId) : undefined) ??
    getMaxDigitsForGrid(grid.rows, grid.cols, isDirecType);

  // Get the effective cell ID (considering merged cells)
  // Uses the same logic as InputHandlerLayer keyboard handler
  const getEffectiveCellId = (): string | null => {
    if (!numberSelection) return null;

    return resolveSelection(numberSelection);
  };

  const effectiveCellId = getEffectiveCellId();

  // Get current number value in selected cell (or merged cell group)
  const getCurrentValue = (): string | null => {
    if (isDirectionalMode) {
      if (!effectiveCellId) return null;
      const existingNumber = findDirectionalNumberByCellId(puzzle[dataLayer].numbers, effectiveCellId);
      return existingNumber?.number.value ?? null;
    }

    if (!effectiveCellId) return null;
    const position = toolSettings.numberPosition || 'center';
    const cornerIndex = toolSettings.cornerIndex ?? 0;
    const sideIndex = toolSettings.sideIndex ?? 0;

    // Find number matching position and index
    const existing = findNumberEntry(puzzle[dataLayer].numbers, effectiveCellId, position, {
      cornerIndex,
      sideIndex,
    });
    return existing?.number.value || null;
  };

  const currentValue = getCurrentValue();
  const direction = arrows && effectiveCellId
    ? findNumberEntry(puzzle.problem.numbers, effectiveCellId, 'center')?.number.direction : undefined;
  const domain = inputDomain({ currentSchemaId, workspaceNumbers, workspaceSymbolReading, grid, topology, useTopology, puzzle },
    editableLayer, effectiveCellId, toolSettings.numberPosition);
  const digitValue = (digit: number) => domain
    ? nextDigit(domain, currentValue, String(digit))
    : appendDigit(currentValue === '?' ? null : currentValue, String(digit), maxDigits);

  // Update number value in cell (or merged cell group)
  const updateNumberValue = (newValue: string, clueShade?: 'black' | 'white') => {
    if (!editableLayer) return;
    if (arrows && effectiveCellId) return writeCountArrow(state, effectiveCellId, newValue);
    const unknown = newValue === '?' && allowUnknown;
    const useDirectionalClue = isDirectionalMode && (unknown || newValue === '' || isNumericString(newValue));

    if (useDirectionalClue) {
      // For directional mode, use directionalClue
      if (!effectiveCellId) return;

      // Update the existing clue so its ID, direction and styling survive.
      const existingNumberEntry = effectiveCellId
        ? findDirectionalNumberByCellId(puzzle[dataLayer].numbers, effectiveCellId)
        : null;
      if (existingNumberEntry) {
        if (!newValue) removeNumber(existingNumberEntry.id);
        else updateNumber(existingNumberEntry.id, unknown ? '?' : String(parseInt(newValue, 10)),
          isPaintSchema ? { color: toolSettings.color, size: 'large' } : undefined);
        return;
      }

      // Add new directional number if value is not empty
      if (newValue) {
        // Use 0 for no direction (will display as centered number without arrow)
        const direction = toPenpaDirection(toolSettings.arrowDirection);
        addDirectionalClue({
          cellId: effectiveCellId,
          direction: direction as 0 | 1 | 2 | 3 | 4,
          value: unknown ? -2 : parseInt(newValue, 10),
          layer: dataLayer,
          angle: null,
          color: toolSettings.color,
        });
      }
      return;
    }

    if (!effectiveCellId) return;

    const position = toolSettings.numberPosition || 'center';
    const cornerIndex = toolSettings.cornerIndex ?? 0;
    const sideIndex = toolSettings.sideIndex ?? 0;

    // Other positions and entries in this cell are independent editing targets.
    const existingEntry = findNumberEntry(puzzle[dataLayer].numbers, effectiveCellId, position, {
      cornerIndex,
      sideIndex,
    });

    if (existingEntry) {
      if (!newValue) removeNumber(existingEntry.id);
      else updateNumber(existingEntry.id, newValue,
        clueShade ? { clueShade } : isPaintSchema ? { color: toolSettings.color, size: toolSettings.numberSize || 'large' } : undefined);
      return;
    }

    // Add new number if value is not empty
    if (newValue) {
      addNumber({
        cellId: effectiveCellId,
        value: newValue,
        ...(clueShade && { clueShade }),
        size: toolSettings.numberSize || 'large',
        position,
        cornerIndex,
        sideIndex,
        color: toolSettings.color || '#000000',
        layer: dataLayer,
      });
    }
  };

  // Handle number button click - append digit to current value
  const handleNumberClick = (num: number) => {
    if (!numberSelection) return;

    const nextValue = digitValue(num);
    if (nextValue !== undefined) updateNumberValue(nextValue);
  };

  // Handle special button click (? replaces entire value)
  const handleSpecialClick = (value: string) => {
    if (!numberSelection || !allowUnknown) return;
    updateNumberValue(value);
  };

  // Handle alphabet button click - replaces entire value with the letter
  const handleAlphabetClick = (letter: string) => {
    if (!numberSelection) return;
    // Non-numeric input is disabled for constraint/directional number inputs
    if (isDirectionalMode) return;
    // Apply case transformation
    const finalLetter = isUpperCase ? letter.toUpperCase() : letter.toLowerCase();
    updateNumberValue(finalLetter);
    advanceWordSelection();
  };

  // Convert hiragana to katakana
  const toKatakana = (char: string): string => {
    return char.replace(/[\u3041-\u3096]/g, (match) =>
      String.fromCharCode(match.charCodeAt(0) + 0x60)
    );
  };

  // Handle hiragana/katakana button click - replaces entire value with the character
  const handleHiraganaClick = (char: string) => {
    if (!numberSelection) return;
    if (isDirectionalMode) return;
    const finalChar = isKatakana ? toKatakana(char) : char;
    updateNumberValue(finalChar);
    advanceWordSelection();
  };

  // Handle custom input submission
  const handleCustomSubmit = () => {
    if (!numberSelection || !customInput) return;
    if (isDirectionalMode && !isNumericString(customInput)) return;
    const nextValue = limitNumericString(customInput, maxDigits);
    updateNumberValue(nextValue);
    setCustomInput('');
  };

  // Handle backspace - remove last digit
  const handleBackspace = () => {
    if (!numberSelection || !currentValue) return;

    if (domain?.clueFrame === 'gate') {
      updateNumberValue(eraseGateDigit(currentValue));
    } else if (domain?.clueFrame === 'reflect') {
      updateNumberValue(eraseMirrorDigit(currentValue));
    } else if (domain?.clueFrame === 'floor') {
      updateNumberValue(eraseFloor(currentValue));
    } else if (currentValue.length <= 1 || (inline && !isNumericString(currentValue))) {
      // Remove entirely if only one character
      updateNumberValue('');
    } else {
      // Remove last digit
      updateNumberValue(currentValue.slice(0, -1));
    }
  };

  // Handle clear button - remove all
  const handleClear = () => {
    if (!numberSelection) return;
    updateNumberValue('');
  };

  const isDisabled = !effectiveCellId || !editableLayer;

  // Alphabet rows for the keyboard layout
  const alphabetRows = [
    ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
    ['H', 'I', 'J', 'K', 'L', 'M', 'N'],
    ['O', 'P', 'Q', 'R', 'S', 'T', 'U'],
    ['V', 'W', 'X', 'Y', 'Z'],
  ];

  // Hiragana rows (a to wa)
  const hiraganaRows = [
    ['あ', 'い', 'う', 'え', 'お'],
    ['か', 'き', 'く', 'け', 'こ'],
    ['さ', 'し', 'す', 'せ', 'そ'],
    ['た', 'ち', 'つ', 'て', 'と'],
    ['な', 'に', 'ぬ', 'ね', 'の'],
    ['は', 'ひ', 'ふ', 'へ', 'ほ'],
    ['ま', 'み', 'む', 'め', 'も'],
    ['や', 'ゆ', 'よ'],
    ['ら', 'り', 'る', 'れ', 'ろ'],
    ['わ', 'を', 'ん'],
  ];

  // Check if non-numeric modes are disabled (for constraint/directional inputs)
  const isNonNumericDisabled = isDirectionalMode;
  const panelMode = toolSettings.numberInputMode ?? 'number';
  const isUpperCase = toolSettings.numberInputCase !== 'lower';
  const isKatakana = toolSettings.numberInputKana === 'katakana';
  const wordDirection = toolSettings.numberWordDirection ?? 'horizontal';

  const setPanelMode = useCallback(
    (mode: InputPanelMode) => {
      setToolSettings({ numberInputMode: mode });
    },
    [setToolSettings]
  );

  const advanceWordSelection = useCallback(() => {
    if (!numberSelection) return;
    if (panelMode === 'number' || isNonNumericDisabled) return;
    const delta =
      wordDirection === 'vertical'
        ? { dr: 1, dc: 0 }
        : { dr: 0, dc: 1 };
    const next = moveSelection(numberSelection, delta);
    if (!next || next.cellId === numberSelection.cellId) return;
    setNumberSelection(next);
  }, [isNonNumericDisabled, numberSelection, panelMode, setNumberSelection, wordDirection, moveSelection]);

  useEffect(() => {
    if (!onLayoutChange) return;
    const frame = requestAnimationFrame(() => {
      const height = panelRef.current?.offsetHeight ?? 0;
      onLayoutChange(height);
    });
    return () => cancelAnimationFrame(frame);
  }, [onLayoutChange, panelMode, isKatakana, isUpperCase, customInput]);

  useEffect(() => {
    if (!isNonNumericDisabled) return;
    if (panelMode !== 'number') {
      setToolSettings({ numberInputMode: 'number' });
    }
  }, [isNonNumericDisabled, panelMode, setToolSettings]);

  // The two layouts share selection resolution, editing and history. A rule
  // board supplies its own special keys, such as ? and 1+, next to the pad.
  const letters = domain?.letters;
  const params = puzzle.problem.ruleParameters;
  const pairs = domain?.pairSymbols;
  const tone = (domain?.clueFrame === 'dual' || currentSchemaId === 'castle') && effectiveCellId
    ? findNumberEntry(puzzle.problem.numbers, effectiveCellId, 'center')?.number.clueShade : undefined;
  const entry = entryProfile(currentSchemaId);
  const abc = entry === 'abc';
  const blockMax = entry === 'blocks' || entry === 'sums' ? entryMax(entry, grid.rows, grid.cols, puzzle.problem) : undefined;
  const keys = pairs ? [...pairs] : !letters ? [] : fillInput || abc ? domain.marks : domain.limit === 'lineLetters' ? [...letterSet(params?.lineLetters ?? 0)] :
    Array.from(new Set(params?.list?.join(''))).sort();
  const wall = editableLayer === 'answer' && usesWallDigits(workspaceRing);
  const white = editableLayer === 'answer' && workspaceRing === 'circle-lengths';
  const max = white ? domain?.max ?? 0 : wall && workspaceRing === 'line-digits'
    ? readCount('lineDigits', puzzle.problem.ruleParameters?.lineDigits, grid.rows * grid.cols) ?? 0
    : wallDigitMax(workspaceRing);
  const count = numberedLineProfile(currentSchemaId);
  const digits = currentSchemaId === 'hebiichigo' ? (isEditMode ? [0,1,2,3,4,5] : [1,2,3,4,5]) :
    count === 'keywest' || count === 'litherslink' ? [0, 1, 2, 3, 4] :
    wall || white || blockMax !== undefined && blockMax < 10
    ? Array.from({ length: blockMax ?? max }, (_, i) => i + 1)
    : [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];
  const division = isEditMode ? divisionProfile(currentSchemaId) : undefined;
  if (inline && entry === 'directions') {
    return <DivisionInput kind={isEditMode ? 'directionClue' : 'directionAnswer'} disabled={isDisabled || !domain?.marks.length}
      current={currentValue} write={updateNumberValue} />;
  }
  if (inline && entry === 'signs') {
    return <DivisionInput kind={isEditMode ? 'signClue' : 'signAnswer'} disabled={isDisabled || !domain?.marks.length}
      current={currentValue} write={updateNumberValue} />;
  }
  if (inline && currentSchemaId === 'railpool') {
    return <DivisionInput kind="lengths" disabled={isDisabled} current={currentValue === unusedSquare ? null : currentValue} write={updateNumberValue} />;
  }
  if (inline && (division === 'sign' || division === 'compass' || division === 'letter' || division === 'lengths' || isPiece(division))) {
    return <DivisionInput kind={division} disabled={isDisabled} current={currentValue} write={updateNumberValue} />;
  }
  if (inline) return <div className="grid grid-cols-6 gap-1 sm:flex sm:flex-wrap sm:justify-center"
    role="group" aria-label={t(pairs ? 'ruleDb.poleEntry' : letters ? 'ruleDb.letter' : 'tool.number')}>
    {currentSchemaId === 'castle' && (['white','gray','black'] as const).map(shade =>
      <button key={shade} className="btn-office w-10 justify-center sm:w-8 aria-pressed:ring-2 aria-pressed:ring-inset aria-pressed:ring-purple-600"
        type="button" disabled={isDisabled} title={t('castle.' + shade)} aria-label={t('castle.' + shade)}
        aria-pressed={!!currentValue && (tone ?? 'gray') === shade}
        onClick={() => effectiveCellId && writeCountArrow(state, effectiveCellId, undefined, undefined, shade)}>
        <Square size={16} fill={shade === 'gray' ? '#c4c4c4' : shade} stroke="#171717" />
      </button>)}
    {count === 'bdwalk' && stops.map(mark =>
      <button key={mark} type="button" disabled={isDisabled} title={t('bdwalk.' + mark)} aria-label={t('bdwalk.' + mark)}
        className="btn-office w-10 justify-center font-bold sm:w-8 aria-pressed:ring-2 aria-pressed:ring-inset aria-pressed:ring-purple-600"
        aria-pressed={stopClue(currentValue)?.stop === mark} onClick={() => updateNumberValue(toggleStop(currentValue, mark))}>
        {mark === 'start' ? 'S' : 'G'}
      </button>)}
    {(count === 'bdwalk' || count === 'herugolf') && (count === 'bdwalk' ? lifts : ['hole', 'water'] as const).map(mark => {
      const glyph = { 'lift-up': '↑', 'lift-down': '↓', lift: '↕', hole: 'H', water: '≈' };
      const name = t(count + '.' + mark);
      return <button key={mark} type="button" disabled={isDisabled} title={name} aria-label={name}
        className="btn-office w-10 justify-center text-lg sm:w-8 aria-pressed:ring-2 aria-pressed:ring-inset aria-pressed:ring-purple-600"
        aria-pressed={currentValue === mark} onClick={() => updateNumberValue(mark)}>{glyph[mark]}</button>;
    })}
    {count === 'loopsp' && pipeTypes.map(({ mark, glyph }) =>
      <button key={mark} type="button" disabled={isDisabled} title={t('loopsp.' + mark)} aria-label={t('loopsp.' + mark)}
        className="btn-office w-10 justify-center text-lg sm:w-8 aria-pressed:ring-2 aria-pressed:ring-inset aria-pressed:ring-purple-600"
        aria-pressed={mark === currentValue} onClick={() => updateNumberValue(mark)}>{glyph}</button>)}
    {arrows && ([[1, 'up', '↑'], [2, 'down', '↓'], [3, 'left', '←'], [4, 'right', '→']] as const).map(([d, name, symbol]) =>
      <button type="button" key={name} disabled={isDisabled}
        className="btn-office w-10 justify-center sm:w-8 aria-pressed:ring-2 aria-pressed:ring-inset aria-pressed:ring-purple-600"
        title={t('direction.' + name)} aria-label={t('direction.' + name)}
        aria-pressed={direction === d}
        onClick={() => effectiveCellId && writeCountArrow(state, effectiveCellId, undefined, d)}>{symbol}</button>)}
    {arrows && currentSchemaId === 'yajisoko' && ([['box','□'],['wall','■'],['∞','∞']] as const).map(([value, glyph]) =>
      <button key={value} type="button" disabled={isDisabled} title={t('yajisoko.' + value)} aria-label={t('yajisoko.' + value)}
        className="btn-office w-10 justify-center text-lg sm:w-8 aria-pressed:ring-2 aria-pressed:ring-inset aria-pressed:ring-purple-600"
        aria-pressed={currentValue === value} onClick={() => updateNumberValue(value)}>{glyph}</button>)}
    {arrows && isArrowPuzzle(currentSchemaId) && currentSchemaId !== 'yajisoko' &&
      <button type="button" disabled={isDisabled}
        className="btn-office w-10 justify-center sm:w-8 aria-pressed:ring-2 aria-pressed:ring-inset aria-pressed:ring-purple-600"
        title={t(currentSchemaId === 'firefly' ? 'arrowClue.noDot' : 'arrowClue.noArrow')}
        aria-label={t(currentSchemaId === 'firefly' ? 'arrowClue.noDot' : 'arrowClue.noArrow')}
        aria-pressed={!!currentValue && !direction}
        onClick={() => effectiveCellId && writeCountArrow(state, effectiveCellId, undefined, 0)}>
        {currentSchemaId === 'castle' ? <svg aria-hidden="true" viewBox="0 0 20 20" width={19} height={19}>
          <path d="M2 10H17 M11 4L17 10L11 16 M3 17L17 3" stroke="currentColor" strokeWidth={1.8} fill="none" />
        </svg> : currentSchemaId === 'firefly' ? '○' : '■'}
      </button>}
    {domain?.clueFrame === 'gate' && gateMarks.map(mark => {
      const label = t('slalom.' + mark);
      return <button type="button" key={mark} className="btn-office w-10 justify-center sm:w-8 aria-pressed:ring-2 aria-pressed:ring-inset aria-pressed:ring-purple-600"
        aria-label={label} title={label} disabled={isDisabled} aria-pressed={gateClue(currentValue)?.mark === mark}
        onClick={() => updateNumberValue(markGate(currentValue, mark))}>
        <svg aria-hidden="true" viewBox="-50 -50 100 100" height={19} width={19}><SlalomMark mark={mark} /></svg>
      </button>;
    })}
    {domain?.clueFrame === 'reflect' && mirrorTypes.map(mark => {
      const label = t('mirror.' + mark);
      return <button type="button" key={mark} className="btn-office w-10 justify-center sm:w-8 aria-pressed:ring-2 aria-pressed:ring-inset aria-pressed:ring-purple-600"
        aria-label={label} title={label} disabled={isDisabled} aria-pressed={mirrorClue(currentValue)?.mark === mark}
        onClick={() => updateNumberValue(setMirror(currentValue, mark))}>
        <svg aria-hidden="true" viewBox="-50 -50 100 100" height={19} width={19}><ReflectMark mark={mark} /></svg>
      </button>;
    })}
    {division === 'elbow' && elbowArrows.map((value, i) =>
      <button key={value} type="button" disabled={isDisabled} className="btn-office w-10 justify-center sm:w-8"
        aria-label={t('direction.' + ['up', 'down', 'left', 'right'][i])}
        aria-pressed={value === currentValue} onClick={() => updateNumberValue(value)}>{value}</button>)}
    {keys.map(value =>
      <button key={value} type="button" className="btn-office w-10 justify-center sm:w-8"
        disabled={isDisabled || !domain?.marks.includes(value)} onClick={() => updateNumberValue(value)}>{value}</button>)}
    {domain?.clueFrame === 'dual' && (['white', 'black'] as const).map(shade => {
      const label = t(shade === 'black' ? 'ruleDb.blackGiven' : 'ruleDb.whiteGiven');
      return <button key={shade} type="button" className="btn-office w-10 justify-center sm:w-8"
        aria-label={label} title={label} aria-pressed={tone === shade} disabled={isDisabled}
        onClick={() => updateNumberValue(currentValue ?? '?', shade)}>
        <Circle size={15} fill={shade} stroke="#171717" aria-hidden="true" />
      </button>;
    })}
    {count === 'curvedata' && domain?.marks.includes(unusedSquare) && <button type="button"
      className="btn-office justify-center w-10 sm:w-8" disabled={isDisabled}
      title={t('inputMode.unused')} aria-label={t('inputMode.unused')} aria-pressed={currentValue === unusedSquare}
      onClick={() => updateNumberValue(unusedSquare)}><Square size={14} fill="currentColor" /></button>}
    {fillInput && domain?.marks.includes('?') && <button type="button"
      className={'btn-office justify-center sm:w-8 ' + (arrows && !isArrowPuzzle(currentSchemaId) ? 'col-span-2 w-full' : 'w-10')}
      disabled={isDisabled} onClick={() => updateNumberValue('?')}>{division === 'elbow' || count === 'loopsp' || count === 'herugolf' || currentSchemaId === 'shugaku' ? '○' : '?'}</button>}
    {!fillInput && !abc && (letters || white) && [['?', pairs ? 'ruleDb.unknownPole' : white ? 'ruleDb.unknownWhite' : 'ruleDb.unknownLetter'],
      ['0', white || letters === 'white' ? 'ruleDb.ink' : 'ruleDb.whiteDot']].map(([value, title]) =>
      <button key={value} type="button" className="btn-office w-10 justify-center sm:w-8"
        title={t(title)} aria-label={t(title)} disabled={isDisabled || !domain?.marks.includes(value)}
        onClick={() => updateNumberValue(value)}>
        {value === '?' ? '?' : white || letters === 'white' ? <Square size={13} fill="currentColor" /> : <Circle size={7} fill="currentColor" />}
      </button>)}
    {!letters && digits.map(digit =>
      <button key={digit} type="button" className="btn-office w-10 justify-center sm:w-8"
        title={count === 'timebomb' && digitValue(digit) === '0' ? t('puzzle.bombRock') : undefined}
        disabled={isDisabled || digitValue(digit) === undefined} onClick={() => handleNumberClick(digit)}>
        {count === 'timebomb' && digitValue(digit) === '0' && <span aria-hidden>●</span>}{digit}
      </button>)}
    {wall && [['?', 'ruleDb.unknownWall'], ['0', 'ruleDb.whiteDot']].map(([value, label]) =>
      <button key={value} type="button" className="btn-office w-10 justify-center sm:w-8" title={t(label)}
        aria-label={t(label)} disabled={isDisabled || !domain?.marks.includes(value)}
        onClick={() => updateNumberValue(value)}>
        {value === '?' ? <Square size={13} fill="currentColor" /> : <Circle size={7} fill="currentColor" />}
      </button>)}
    <button type="button" className={'btn-office w-10 justify-center sm:w-8 ' + (arrows ? 'col-start-6 row-start-2' : '')}
      disabled={isDisabled || !currentValue} aria-label={t('action.backspace')} title={t('action.backspace')} onClick={handleBackspace}><Delete size={15} /></button>
    <button type="button" className="btn-office w-10 justify-center sm:w-8" disabled={isDisabled || !currentValue}
      aria-label={t('action.clear')} title={t('action.clear')} onClick={handleClear}><Eraser size={15} /></button>
  </div>;

  return (
    <div className={docked ? 'grid grid-cols-6 gap-1 sm:grid-cols-12' : 'space-y-1'} ref={panelRef}>
      {panelMode !== 'number' && (
        <>
          <div className="flex items-center gap-1">
            <div className="flex gap-0.5">
              <button
                className={`flex-1 h-6 px-2 text-xs font-medium border rounded-sm transition-colors ${
                  panelMode === 'alphabet'
                    ? 'bg-office-accent text-white border-office-accent'
                    : 'bg-white border-office-border hover:bg-office-ribbon-hover'
                }`}
                onClick={() => setPanelMode('alphabet')}
              >
                ABC
              </button>
              <button
                className={`flex-1 h-6 px-2 text-xs font-medium border rounded-sm transition-colors ${
                  panelMode === 'hiragana'
                    ? 'bg-office-accent text-white border-office-accent'
                    : 'bg-white border-office-border hover:bg-office-ribbon-hover'
                }`}
                onClick={() => setPanelMode('hiragana')}
              >
                あ
              </button>
              <button
                className={`flex-1 h-6 px-2 text-xs font-medium border rounded-sm transition-colors ${
                  panelMode === 'custom'
                    ? 'bg-office-accent text-white border-office-accent'
                    : 'bg-white border-office-border hover:bg-office-ribbon-hover'
                }`}
                onClick={() => setPanelMode('custom')}
              >
                ...
              </button>
            </div>
            {!isNonNumericDisabled && !isPaintSchema && (
              <div className="ml-auto">
                <SegmentedToggle
                  value={wordDirection}
                  options={[
                    {
                      value: 'horizontal',
                      label: t('panel.wordDirection.horizontal', 'Across'),
                    },
                    {
                      value: 'vertical',
                      label: t('panel.wordDirection.vertical', 'Down'),
                    },
                  ]}
                  onChange={(direction) => setToolSettings({ numberWordDirection: direction })}
                  buttonClassName="h-6 px-2 text-xs"
                />
              </div>
            )}
          </div>
        </>
      )}

      {panelMode === 'number' ? (
        <>
          {/* Number pad grid - tenkey layout, compact size */}
          <div className={docked ? 'contents' : 'grid grid-cols-3 gap-0.5'}>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
              <button
                key={num}
                disabled={isDisabled}
                className={`w-full h-7 text-sm font-medium border rounded-sm transition-colors ${
                  isDisabled
                    ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                    : 'bg-white border-office-border hover:bg-office-ribbon-hover active:bg-office-accent active:text-white'
                }`}
                onClick={() => handleNumberClick(num)}
              >
                {num}
              </button>
            ))}
          </div>

          {/* Bottom row: ?, 0, Backspace */}
          <div className={docked ? 'contents' : 'grid grid-cols-3 gap-0.5'}>
            <button
              disabled={isDisabled || !allowUnknown}
              className={`w-full h-7 text-sm font-medium border rounded-sm transition-colors ${
                currentValue === '?'
                  ? 'bg-office-accent text-white border-office-accent'
                  : isDisabled || !allowUnknown
                  ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                  : 'bg-white border-office-border hover:bg-office-ribbon-hover'
              }`}
              onClick={() => handleSpecialClick('?')}
              title={t('tool.number.unknown', 'Unknown')}
            >
              ?
            </button>
            <button
              disabled={isDisabled}
              className={`w-full h-7 text-sm font-medium border rounded-sm transition-colors ${
                isDisabled
                  ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                  : 'bg-white border-office-border hover:bg-office-ribbon-hover active:bg-office-accent active:text-white'
              }`}
              onClick={() => handleNumberClick(0)}
            >
              0
            </button>
            <button
              disabled={isDisabled}
              className={`w-full h-7 text-sm font-medium border rounded-sm transition-colors ${
                isDisabled
                  ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                  : 'bg-yellow-50 text-yellow-700 border-yellow-200 hover:bg-yellow-100'
              }`}
              onClick={handleBackspace}
              title={t('action.backspace', 'Backspace')}
            >
              ←
            </button>
          </div>
        </>
      ) : panelMode === 'alphabet' ? (
        <>
          {/* Alphabet pad grid */}
          {alphabetRows.map((row, rowIndex) => (
            <div key={rowIndex} className="grid gap-0.5" style={{ gridTemplateColumns: `repeat(${row.length}, 1fr)` }}>
              {row.map((letter) => {
                const displayLetter = isUpperCase ? letter : letter.toLowerCase();
                return (
                  <button
                    key={letter}
                    disabled={isDisabled}
                    className={`w-full h-7 text-sm font-medium border rounded-sm transition-colors ${
                      currentValue === displayLetter
                        ? 'bg-office-accent text-white border-office-accent'
                        : isDisabled
                        ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                        : 'bg-white border-office-border hover:bg-office-ribbon-hover active:bg-office-accent active:text-white'
                    }`}
                    onClick={() => handleAlphabetClick(letter)}
                  >
                    {displayLetter}
                  </button>
                );
              })}
            </div>
          ))}

          {/* Shift, Backspace and ? buttons */}
          <div className="grid grid-cols-3 gap-0.5">
            <button
              className={`w-full h-7 text-sm font-medium border rounded-sm transition-colors ${
                isUpperCase
                  ? 'bg-office-accent text-white border-office-accent'
                  : 'bg-white border-office-border hover:bg-office-ribbon-hover'
              }`}
              onClick={() =>
                setToolSettings({ numberInputCase: isUpperCase ? 'lower' : 'upper' })
              }
              title={isUpperCase ? 'Uppercase' : 'Lowercase'}
            >
              ⇧
            </button>
            <button
              disabled={isDisabled}
              className={`w-full h-7 text-sm font-medium border rounded-sm transition-colors ${
                isDisabled
                  ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                  : 'bg-yellow-50 text-yellow-700 border-yellow-200 hover:bg-yellow-100'
              }`}
              onClick={handleBackspace}
              title={t('action.backspace', 'Backspace')}
            >
              ←
            </button>
            <button
              disabled={isDisabled || !allowUnknown}
              className={`w-full h-7 text-sm font-medium border rounded-sm transition-colors ${
                currentValue === '?'
                  ? 'bg-office-accent text-white border-office-accent'
                  : isDisabled || !allowUnknown
                  ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                  : 'bg-white border-office-border hover:bg-office-ribbon-hover'
              }`}
              onClick={() => handleSpecialClick('?')}
              title={t('tool.number.unknown', 'Unknown')}
            >
              ?
            </button>
          </div>
        </>
      ) : panelMode === 'hiragana' ? (
        <>
          {/* Hiragana/Katakana pad grid */}
          <div className="space-y-0.5">
            {hiraganaRows.map((row, rowIndex) => (
              <div key={rowIndex} className="grid gap-0.5" style={{ gridTemplateColumns: `repeat(5, 1fr)` }}>
                {row.map((char) => {
                  const displayChar = isKatakana ? toKatakana(char) : char;
                  return (
                    <button
                      key={char}
                      disabled={isDisabled}
                      className={`w-full h-7 text-sm font-medium border rounded-sm transition-colors ${
                        currentValue === displayChar
                          ? 'bg-office-accent text-white border-office-accent'
                          : isDisabled
                          ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                          : 'bg-white border-office-border hover:bg-office-ribbon-hover active:bg-office-accent active:text-white'
                      }`}
                      onClick={() => handleHiraganaClick(char)}
                    >
                      {displayChar}
                    </button>
                  );
                })}
                {/* Fill empty cells for rows with less than 5 characters */}
                {row.length < 5 && Array.from({ length: 5 - row.length }).map((_, i) => (
                  <div key={`empty-${i}`} className="w-full h-7" />
                ))}
              </div>
            ))}
          </div>

          {/* Hiragana/Katakana toggle, Backspace and ? buttons */}
          <div className="grid grid-cols-3 gap-0.5">
            <button
              className={`w-full h-7 text-sm font-medium border rounded-sm transition-colors ${
                isKatakana
                  ? 'bg-office-accent text-white border-office-accent'
                  : 'bg-white border-office-border hover:bg-office-ribbon-hover'
              }`}
              onClick={() =>
                setToolSettings({ numberInputKana: isKatakana ? 'hiragana' : 'katakana' })
              }
              title={isKatakana ? 'Katakana' : 'Hiragana'}
            >
              {isKatakana ? 'ア' : 'あ'}
            </button>
            <button
              disabled={isDisabled}
              className={`w-full h-7 text-sm font-medium border rounded-sm transition-colors ${
                isDisabled
                  ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                  : 'bg-yellow-50 text-yellow-700 border-yellow-200 hover:bg-yellow-100'
              }`}
              onClick={handleBackspace}
              title={t('action.backspace', 'Backspace')}
            >
              ←
            </button>
            <button
              disabled={isDisabled || !allowUnknown}
              className={`w-full h-7 text-sm font-medium border rounded-sm transition-colors ${
                currentValue === '?'
                  ? 'bg-office-accent text-white border-office-accent'
                  : isDisabled || !allowUnknown
                  ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                  : 'bg-white border-office-border hover:bg-office-ribbon-hover'
              }`}
              onClick={() => handleSpecialClick('?')}
              title={t('tool.number.unknown', 'Unknown')}
            >
              ?
            </button>
          </div>
        </>
      ) : (
        <>
          {/* Custom input mode */}
          <div className="space-y-1">
            <input
              type="text"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handleCustomSubmit();
                }
              }}
              placeholder={t('tool.number.customPlaceholder', 'Enter text...')}
              className="w-full h-8 px-2 text-sm border border-office-border rounded-sm focus:outline-none focus:border-office-accent"
              disabled={isDisabled}
            />
            <button
              disabled={isDisabled || !customInput}
              className={`w-full h-7 text-sm font-medium border rounded-sm transition-colors ${
                isDisabled || !customInput
                  ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                  : 'bg-office-accent text-white border-office-accent hover:bg-blue-600'
              }`}
              onClick={handleCustomSubmit}
            >
              {t('action.apply', 'Apply')}
            </button>
          </div>

          {/* Backspace and ? buttons */}
          <div className="grid grid-cols-2 gap-0.5">
            <button
              disabled={isDisabled}
              className={`w-full h-7 text-sm font-medium border rounded-sm transition-colors ${
                isDisabled
                  ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                  : 'bg-yellow-50 text-yellow-700 border-yellow-200 hover:bg-yellow-100'
              }`}
              onClick={handleBackspace}
              title={t('action.backspace', 'Backspace')}
            >
              ←
            </button>
            <button
              disabled={isDisabled || !allowUnknown}
              className={`w-full h-7 text-sm font-medium border rounded-sm transition-colors ${
                currentValue === '?'
                  ? 'bg-office-accent text-white border-office-accent'
                  : isDisabled || !allowUnknown
                  ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                  : 'bg-white border-office-border hover:bg-office-ribbon-hover'
              }`}
              onClick={() => handleSpecialClick('?')}
              title={t('tool.number.unknown', 'Unknown')}
            >
              ?
            </button>
          </div>
        </>
      )}

      {/* Clear button - compact */}
      <button
        disabled={isDisabled}
        className={`${docked ? 'col-span-full ' : ''}w-full h-6 text-xs font-medium border rounded-sm transition-colors ${
          isDisabled
            ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
            : 'bg-red-50 text-red-600 border-red-200 hover:bg-red-100'
        }`}
        onClick={handleClear}
        title={t('action.clear', 'Clear')}
      >
        {t('action.clear', 'Clear')}
      </button>
    </div>
  );
};
