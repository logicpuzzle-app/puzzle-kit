import { useCellFinder } from '../../../hooks/useCellFinder';
import React, { useState, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Pipette } from 'lucide-react';
import { usePuzzleStore, usePuzzleStoreApi } from '../../../store/puzzleStoreContext';
import { toDataLayer, LineElement } from '../../../types';
import { getEditableDataLayer } from '../../../utils/editPolicy';
import { isDirectionalNumber } from '../../../utils/numberEntries';

import { COLOR_PALETTE } from './palettes';

interface ColorSelectorProps {
  compact?: boolean;
}

export const ColorSelector: React.FC<ColorSelectorProps> = ({ compact = false }) => {
  const { t } = useTranslation();
  const {
    toolSettings,
    setToolSettings,
    numberSelection,
    puzzle,
    activeLayer,
    isPlayerMode,
    updateNumber,
    historyManager,
    highlightedLineIds,
    updateLine,
  } = usePuzzleStore();

  const store = usePuzzleStoreApi();
  const pendingPick = useRef<symbol | null>(null);
  React.useEffect(() => () => { pendingPick.current = null; }, [store]);
  const { resolveSelection } = useCellFinder();
  const editableLayer = getEditableDataLayer(activeLayer, isPlayerMode);
  const dataLayer = editableLayer ?? toDataLayer(activeLayer);
  const [customColor, setCustomColor] = useState(toolSettings.color);
  const colorInputRef = useRef<HTMLInputElement>(null);

  // Check if there are selected lines (for line category tools)
  const selectedLines = React.useMemo(() => {
    if (toolSettings.currentCategory !== 'line' &&
        toolSettings.currentCategory !== 'edge' &&
        toolSettings.currentCategory !== 'wall') {
      return [];
    }
    const layerData = puzzle[dataLayer];
    return highlightedLineIds
      .map(id => layerData.lines[id])
      .filter((line): line is LineElement => line !== undefined && !line.isFree);
  }, [puzzle, dataLayer, highlightedLineIds, toolSettings.currentCategory]);

  const hasSelectedLines = selectedLines.length > 0;
  const selectedLinesColor = hasSelectedLines && selectedLines.every(l => l.color === selectedLines[0].color)
    ? selectedLines[0].color
    : null;

  const handleColorChange = useCallback((newColor: string) => {
    pendingPick.current = null;
    setToolSettings({ color: newColor });
    setCustomColor(newColor);
    if (!editableLayer) return;

    const ownGroup = !historyManager.isInGroup();
    if (ownGroup) historyManager.startGroup();
    try {
      if (hasSelectedLines) {
        for (const id of highlightedLineIds) {
          const line: LineElement | undefined = puzzle[editableLayer].lines[id];
          if (line?.id === id && line.layer === editableLayer && !line.isFree) updateLine(id, { color: newColor });
        }
      }

      if (!numberSelection || !toolSettings.currentTool.startsWith('number')) return;
      const cellId = resolveSelection(numberSelection);
      if (cellId === null) return;
      const directional = toolSettings.currentTool === 'number-directional';
      const position = directional ? 'center' : toolSettings.numberPosition;
      const entries = Object.entries(puzzle[editableLayer].numbers).filter(([, number]) => {
        if (number.cellId !== cellId || number.position !== position) return false;
        if (directional) return isDirectionalNumber(number);
        if (position === 'corner') return number.cornerIndex === toolSettings.cornerIndex;
        if (position === 'side') return number.sideIndex === toolSettings.sideIndex;
        return true;
      });
      // Candidates share a slot intentionally. A single-valued slot must be unambiguous.
      if (position !== 'candidates' && entries.length !== 1) return;
      if (entries.some(([id, number]) => number.id !== id || number.layer !== editableLayer)) return;
      for (const [id, number] of entries) {
        updateNumber(id, number.value, { color: newColor });
      }
    } finally {
      if (ownGroup) historyManager.endGroup();
    }
  }, [numberSelection, resolveSelection, toolSettings, puzzle, editableLayer, updateNumber,
    setToolSettings, hasSelectedLines, highlightedLineIds, updateLine, historyManager]);

  const handleCustomColorInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const newColor = e.target.value;
    handleColorChange(newColor);
  }, [handleColorChange]);

  const openColorPicker = useCallback(() => {
    colorInputRef.current?.click();
  }, []);

  // Eyedropper API (if supported by browser)
  const handleEyedropper = useCallback(async () => {
    if (!('EyeDropper' in window)) {
      // Fallback: just open color picker
      openColorPicker();
      return;
    }
    const request = Symbol();
    pendingPick.current = request;
    const origin = store.getState();
    try {
      // @ts-expect-error EyeDropper is not in TypeScript types yet
      const eyeDropper = new window.EyeDropper();
      const result = await eyeDropper.open();
      const now = store.getState();
      if (pendingPick.current !== request || now.documentToken !== origin.documentToken ||
          now.puzzle !== origin.puzzle || now.activeLayer !== origin.activeLayer ||
          now.grid !== origin.grid || now.topology !== origin.topology || now.isPlayerMode !== origin.isPlayerMode ||
          now.numberSelection !== origin.numberSelection || now.toolSettings !== origin.toolSettings ||
          now.highlightedLineIds !== origin.highlightedLineIds) return;
      if (result?.sRGBHex) {
        handleColorChange(result.sRGBHex);
      }
    } catch {
      // User cancelled or error - do nothing
    }
  }, [handleColorChange, openColorPicker, store]);

  // Compact mode: color picker + full palette in one row
  if (compact) {
    const currentColor = hasSelectedLines && selectedLinesColor ? selectedLinesColor : toolSettings.color;
    return (
      <div className="flex items-center gap-1 flex-1">
        <input
          ref={colorInputRef}
          type="color"
          value={currentColor}
          onChange={handleCustomColorInputChange}
          className="w-5 h-5 p-0 border border-office-border rounded cursor-pointer flex-shrink-0"
          title={t('prop.customColor') || 'Custom color'}
        />
        <div className="flex gap-0.5 flex-wrap flex-1">
          {COLOR_PALETTE.map((color) => {
            const isActive = currentColor === color;
            return (
              <button
                key={color}
                className={`w-4 h-4 border rounded-sm transition-all ${
                  isActive
                    ? 'border-office-accent border-2 scale-110'
                    : 'border-office-border hover:border-office-accent'
                }`}
                style={{ backgroundColor: color }}
                onClick={() => handleColorChange(color)}
                title={color}
              />
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-col gap-2">
        {/* Color palette */}
        <div className="flex gap-0.5 flex-wrap">
          {COLOR_PALETTE.map((color) => {
            // Use selected lines' color if available, otherwise toolSettings
            const isActive = hasSelectedLines
              ? selectedLinesColor === color
              : toolSettings.color === color;
            return (
              <button
                key={color}
                className={`w-5 h-5 border rounded-sm transition-all ${
                  isActive
                    ? 'border-office-accent border-2 scale-110'
                    : 'border-office-border hover:border-office-accent'
                }`}
                style={{ backgroundColor: color }}
                onClick={() => handleColorChange(color)}
                title={color}
              />
            );
          })}
        </div>

        {/* Custom color row */}
        <div className="flex items-center gap-1">
          {/* Hidden color input */}
          <input
            ref={colorInputRef}
            type="color"
            value={hasSelectedLines && selectedLinesColor ? selectedLinesColor : customColor}
            onChange={handleCustomColorInputChange}
            className="w-6 h-6 p-0 border border-office-border rounded cursor-pointer"
            title={t('prop.customColor') || 'Custom color'}
          />
          {/* Current color preview */}
          <div
            className="w-8 h-6 border border-office-border rounded"
            style={{ backgroundColor: hasSelectedLines && selectedLinesColor ? selectedLinesColor : toolSettings.color }}
            title={hasSelectedLines && selectedLinesColor ? selectedLinesColor : toolSettings.color}
          />
          {/* Eyedropper button */}
          <button
            className="w-6 h-6 border border-office-border rounded hover:bg-office-ribbon-hover flex items-center justify-center"
            onClick={handleEyedropper}
            title={t('prop.eyedropper') || 'Pick color from screen'}
          >
            <Pipette size={14} />
          </button>
          {/* Swap button */}
          <button
            className="w-6 h-6 text-xs border border-office-border rounded hover:bg-office-ribbon-hover flex items-center justify-center"
            onClick={() =>
              setToolSettings({
                color: toolSettings.secondaryColor,
                secondaryColor: toolSettings.color,
              })
            }
            title={t('prop.swapColors')}
          >
            ⇄
          </button>
          {/* Secondary color indicator */}
          <div
            className="w-5 h-5 border border-office-border rounded-sm cursor-pointer hover:scale-110 transition-transform"
            style={{ backgroundColor: toolSettings.secondaryColor }}
            title={`${t('prop.secondaryColor')}: ${toolSettings.secondaryColor}`}
            onClick={() => handleColorChange(toolSettings.secondaryColor)}
          />
        </div>
      </div>
    </div>
  );
};
