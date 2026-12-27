import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { constraintCatalog } from '../../constraints/ConstraintCatalog';
import { inputModeToTool } from '../../constraints/inputModeMapping';
import type { InputMode } from '../../constraints/types';
import type { ToolSettings } from '../../types';
import { PAINT_CATEGORIES, PAINT_COLOR_SWATCHES } from '../../components/paint/constants';
import type { PaintCategory } from '../../components/paint/types';

const EMPTY_MODES: InputMode[] = [];

const getPaintCategoryForMode = (mode: InputMode): PaintCategory | null => {
  if (mode === 'peke') {
    return 'line';
  }
  const mapping = inputModeToTool[mode];
  const category = mapping?.category;
  switch (category) {
    case 'surface':
      return 'surface';
    case 'number':
      return 'number';
    case 'symbol':
      return 'symbol';
    case 'line':
    case 'edge':
    case 'wall':
      return 'line';
    default:
      return null;
  }
};

type UsePaintModesArgs = {
  toolSettings: ToolSettings;
  currentInputMode: InputMode | null;
  setInputMode: (mode: InputMode) => void;
  setToolSettings: (updates: Partial<ToolSettings>) => void;
};

export const usePaintModes = ({
  toolSettings,
  currentInputMode,
  setInputMode,
  setToolSettings,
}: UsePaintModesArgs) => {
  const paintSchema = constraintCatalog.getSchema('paint');
  const paintModes = paintSchema?.inputModes.play ?? EMPTY_MODES;
  const lastWordModeRef = useRef<ToolSettings['numberInputMode']>('alphabet');
  const isFreehandLine = toolSettings.lineDirections?.includes('freehand') ?? false;
  const wordDirection = toolSettings.numberWordDirection ?? 'horizontal';

  const category = currentInputMode && getPaintCategoryForMode(currentInputMode);
  const activeCategory: PaintCategory = category === 'line' && isFreehandLine
    ? 'freehand'
    : category === 'number' && (toolSettings.numberInputMode ?? 'number') !== 'number'
      ? 'word' : category ?? 'surface';
  const [lastSwatchId, setLastSwatchId] = useState(PAINT_COLOR_SWATCHES[0].id);
  const selectedSwatchId = PAINT_COLOR_SWATCHES.find(swatch => swatch.color === toolSettings.color)?.id ?? lastSwatchId;
  const points = toolSettings.lineGridPoints;
  const lineAnchor: 'cell' | 'vertex' = points?.includes('vertex') && !points.includes('cell') ? 'vertex' : 'cell';

  const categoryModes = useMemo(() => {
    const nextModes: Record<PaintCategory, InputMode[]> = {
      surface: [],
      number: [],
      word: [],
      symbol: [],
      line: [],
      freehand: [],
    };
    paintModes.forEach((mode) => {
      const category = getPaintCategoryForMode(mode);
      if (category) {
        nextModes[category].push(mode);
      }
    });
    nextModes.word = [...nextModes.number];
    nextModes.freehand = [...nextModes.line];
    return nextModes;
  }, [paintModes]);

  const availableCategories = useMemo(
    () =>
      PAINT_CATEGORIES.filter((category) => {
        if (category.id === 'word') {
          return categoryModes.number.length > 0;
        }
        if (category.id === 'freehand') {
          return categoryModes.line.length > 0;
        }
        return categoryModes[category.id].length > 0;
      }),
    [categoryModes]
  );

  useEffect(() => {
    const mode = toolSettings.numberInputMode;
    if (mode && mode !== 'number') {
      lastWordModeRef.current = mode;
    }
  }, [toolSettings.numberInputMode]);

  useEffect(() => {
    if (!paintModes.length) return;
    if (!paintModes.includes(currentInputMode as InputMode)) {
      setInputMode(paintModes[0]);
    }
  }, [paintModes, currentInputMode, setInputMode]);

  const handleInputModeSelect = useCallback(
    (mode: InputMode) => {
      setInputMode(mode);
      const swatch = PAINT_COLOR_SWATCHES.find((item) => item.id === selectedSwatchId);
      if (swatch) {
        setToolSettings({ color: swatch.color });
      }
    },
    [selectedSwatchId, setInputMode, setToolSettings]
  );

  const selectStroke = useCallback(
    (anchor: 'cell' | 'vertex', freehand: boolean) => {
      // Reactivate drawing after the X mark. A vertex-anchored grid line
      // uses the edge tool. Freehand always uses the raw line handler.
      if (currentInputMode !== 'line') handleInputModeSelect('line');
      const edge = anchor === 'vertex' && !freehand;
      const directions = (toolSettings.lineDirections ?? []).filter(dir => dir !== 'freehand');
      setToolSettings({
        currentTool: edge ? 'edge-normal' : 'line-normal',
        currentCategory: edge ? 'edge' : 'line',
        lineGridPoints: [anchor],
        lineDirections: freehand ? ['freehand'] : directions.length ? directions : ['orthogonal'],
      });
    },
    [currentInputMode, handleInputModeSelect, setToolSettings, toolSettings.lineDirections]
  );

  const handleCategorySelect = useCallback(
    (category: PaintCategory) => {
      if (category === 'line' || category === 'freehand') {
        selectStroke(lineAnchor, category === 'freehand');
        return;
      }
      const resolvedCategory = category === 'word' ? 'number' : category;
      const modes = categoryModes[resolvedCategory] ?? [];
      if (!modes.includes(currentInputMode as InputMode) && modes.length > 0) {
        handleInputModeSelect(modes[0]);
      }

      if (category === 'word') {
        setToolSettings({ numberInputMode: lastWordModeRef.current || 'alphabet' });
      } else if (category === 'number') {
        setToolSettings({ numberInputMode: 'number' });
      }
    },
    [categoryModes, currentInputMode, handleInputModeSelect, setToolSettings, selectStroke, lineAnchor]
  );

  const handleSwatchSelect = useCallback(
    (swatchId: string, color: string) => {
      setLastSwatchId(swatchId);
      setToolSettings({ color });
    },
    [setToolSettings]
  );

  const handleLineAnchorChange = useCallback(
    (next: 'cell' | 'vertex') => {
      selectStroke(next, activeCategory === 'freehand');
    },
    [selectStroke, activeCategory]
  );

  const handleWordDirectionChange = useCallback(
    (direction: 'horizontal' | 'vertical') => {
      setToolSettings({ numberWordDirection: direction });
    },
    [setToolSettings]
  );

  return {
    paintModes,
    categoryModes,
    availableCategories,
    activeCategory,
    selectedSwatchId,
    lineAnchor,
    wordDirection,
    handleCategorySelect,
    handleInputModeSelect,
    handleSwatchSelect,
    handleLineAnchorChange,
    handleWordDirectionChange,
  };
};
