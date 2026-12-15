import { useEffect, useCallback } from 'react';
import { usePuzzleStore } from '../store/puzzleStoreContext';
import { getEditableDataLayer } from '../utils/editPolicy';
import { gridCellAt } from '../utils/gridReferences';
import { getCellIndexById } from '../utils/gridUtils';
import { resolveBoardPoint } from '../utils/lineReferences';
import { shouldAllowOutboardForTool } from '../utils/outboardPolicy';

type Shortcut = {
  keys: string[];
  ctrl?: boolean;
  shift?: boolean;
  preventDefault?: boolean;
  when?: () => boolean;
  run: () => void;
};

const isTextInputTarget = (target: EventTarget | null): boolean => {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  if (target.isContentEditable) return true;
  return false;
};

type KeyboardShortcutOptions = {
  allowLayerToggle?: boolean;
};

export function useKeyboardShortcuts(options: KeyboardShortcutOptions = {}) {
  const {
    undo,
    redo,
    setToolSettings,
    toolSettings,
    activeLayer,
    isPlayerMode,
    setActiveLayer,
    setZoom,
    setPan,
    setPanMode,
    canvas,
    cursorCell,
    setCursorCell,
    grid,
    topology,
    useTopology,
    puzzle,
    addSymbol,
    removeSymbol,
    highlightedLineIds,
    setHighlightedLineIds,
    removeLine,
    removeSelectedAnnotations,
  } = usePuzzleStore();

  const allowLayerToggle = options.allowLayerToggle !== false;
  const editableLayer = getEditableDataLayer(activeLayer, isPlayerMode);

  const moveCursorByDelta = useCallback(
    (dRow: number, dCol: number) => {
      let newCellId: string | null = null;

      if (useTopology) {
        if (!topology) return;
        if (cursorCell) {
          const currentCell = topology.cells.get(cursorCell);
          if (currentCell) {
            const angle = Math.atan2(dRow, dCol);
            let bestNeighbor: string | null = null;
            let bestScore = -Infinity;

            for (const neighborId of currentCell.adjacentCells) {
              const neighbor = topology.cells.get(neighborId);
              if (neighbor && !neighbor.outboard) {
                const dx = neighbor.center.x - currentCell.center.x;
                const dy = neighbor.center.y - currentCell.center.y;
                const neighborAngle = Math.atan2(dy, dx);
                const angleDiff = Math.abs(neighborAngle - angle);
                const wrappedDiff = Math.min(angleDiff, 2 * Math.PI - angleDiff);
                const score = Math.cos(wrappedDiff);
                if (score > bestScore && score > 0.5) {
                  bestScore = score;
                  bestNeighbor = neighborId;
                }
              }
            }

            if (bestNeighbor) {
              newCellId = bestNeighbor;
            }
          }
        } else {
          for (const [cellId, cell] of topology.cells) {
            if (!cell.outboard) {
              newCellId = cellId;
              break;
            }
          }
        }
      } else {
        if (cursorCell) {
          const index = getCellIndexById(cursorCell, grid);
          if (index) {
            const { row, col } = index;
            const newRow = Math.max(0, Math.min(grid.rows - 1, row + dRow));
            const newCol = Math.max(0, Math.min(grid.cols - 1, col + dCol));
            newCellId = gridCellAt(grid, newRow, newCol) ?? null;
          }
        } else {
          newCellId = gridCellAt(grid, 0, 0) ?? null;
        }
      }

      if (newCellId && newCellId !== cursorCell) {
        setCursorCell(newCellId);
      }
    },
    [cursorCell, grid, setCursorCell, topology, useTopology]
  );

  const canEditCursorCell = useCallback(() => {
    if (!editableLayer || cursorCell === null) return false;
    if (useTopology) {
      const cell = topology?.cells.get(cursorCell);
      return !!cell && (!cell.outboard || shouldAllowOutboardForTool(toolSettings.currentTool, activeLayer));
    }
    return resolveBoardPoint(cursorCell, 'cell', { grid, topology, useTopology }) !== null;
  }, [editableLayer, cursorCell, useTopology, topology, grid, toolSettings.currentTool, activeLayer]);

  const deleteSymbolAtCursor = useCallback(() => {
    if (!editableLayer || !canEditCursorCell()) return;
    const dataLayer = editableLayer;
    const layerData = puzzle[dataLayer];
    const symbolEntry = Object.entries(layerData.symbols).find(([, s]) => s.cellId === cursorCell
      && resolveBoardPoint(s.cellId, s.pointType, { grid, topology, useTopology })?.type === 'cell');
    if (symbolEntry) {
      removeSymbol(symbolEntry[0]);
    }
  }, [cursorCell, puzzle, removeSymbol, editableLayer, canEditCursorCell, grid, topology, useTopology]);

  const deleteHighlightedLines = useCallback(() => {
    if (!editableLayer) return;
    if (highlightedLineIds.length === 0) return;
    highlightedLineIds.forEach((id) => removeLine(id));
    setHighlightedLineIds([]);
  }, [editableLayer, highlightedLineIds, removeLine, setHighlightedLineIds]);

  const addTextSymbolAtCursor = useCallback((text: string) => {
    if (!editableLayer || cursorCell === null || !canEditCursorCell()) return;
    addSymbol({
      cellId: cursorCell,
      pointType: 'cell',
      symbolType: `text-free:${text}`,
      size: toolSettings.symbolSize,
      rotation: 0,
      color: toolSettings.color,
      layer: editableLayer,
    });
  }, [addSymbol, cursorCell, toolSettings.color, toolSettings.symbolSize, editableLayer, canEditCursorCell]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (isTextInputTarget(e.target)) return;

      const ctrl = e.ctrlKey || e.metaKey;
      const shift = e.shiftKey;
      const key = e.key.toLowerCase();
      const directionMode = toolSettings.symbolSubMode === 'direction';

      const shortcuts: Shortcut[] = [
        {
          keys: ['z'],
          ctrl: true,
          preventDefault: true,
          run: () => (shift ? redo() : undo()),
        },
        {
          keys: ['y'],
          ctrl: true,
          preventDefault: true,
          run: () => redo(),
        },
        {
          keys: ['=', '+'],
          ctrl: true,
          preventDefault: true,
          run: () => setZoom(canvas.zoom * 1.2),
        },
        {
          keys: ['-'],
          ctrl: true,
          preventDefault: true,
          run: () => setZoom(canvas.zoom / 1.2),
        },
        {
          keys: ['0'],
          ctrl: true,
          preventDefault: true,
          run: () => {
            setZoom(1);
            setPan(0, 0);
          },
        },
        {
          keys: ['tab'],
          preventDefault: true,
          when: () => allowLayerToggle,
          run: () => setActiveLayer(activeLayer === 'problem' ? 'answer' : 'problem'),
        },
        {
          keys: [' '],
          preventDefault: true,
          run: () =>
            setToolSettings({
              color: toolSettings.secondaryColor,
              secondaryColor: toolSettings.color,
            }),
        },
        {
          keys: ['arrowup'],
          preventDefault: true,
          when: () => directionMode,
          run: () => moveCursorByDelta(-1, 0),
        },
        {
          keys: ['arrowdown'],
          preventDefault: true,
          when: () => directionMode,
          run: () => moveCursorByDelta(1, 0),
        },
        {
          keys: ['arrowleft'],
          preventDefault: true,
          when: () => directionMode,
          run: () => moveCursorByDelta(0, -1),
        },
        {
          keys: ['arrowright'],
          preventDefault: true,
          when: () => directionMode,
          run: () => moveCursorByDelta(0, 1),
        },
        {
          keys: ['delete', 'backspace'],
          preventDefault: true,
          when: () => toolSettings.currentTool === 'select' || highlightedLineIds.length > 0 || Boolean(cursorCell),
          run: () => {
            if (toolSettings.currentTool === 'select') {
              removeSelectedAnnotations();
            } else if (highlightedLineIds.length > 0) {
              deleteHighlightedLines();
            } else {
              deleteSymbolAtCursor();
            }
          },
        },
        {
          keys: ['.'],
          preventDefault: true,
          when: () => toolSettings.currentTool.startsWith('symbol') && Boolean(cursorCell),
          run: () => addTextSymbolAtCursor('.'),
        },
        {
          keys: ['?'],
          preventDefault: true,
          when: () => toolSettings.currentTool.startsWith('symbol') && Boolean(cursorCell),
          run: () => addTextSymbolAtCursor('?'),
        },
        {
          keys: ['escape'],
          preventDefault: true,
          run: () => {
            // Reserved for future deselect/cancel
          },
        },
        {
          keys: ['h'],
          preventDefault: true,
          run: () => setPanMode(!canvas.panMode),
        },
      ];

      for (const shortcut of shortcuts) {
        const matchesKey = shortcut.keys.includes(key);
        const matchesCtrl = shortcut.ctrl === undefined ? true : shortcut.ctrl === ctrl;
        const matchesShift = shortcut.shift === undefined ? true : shortcut.shift === shift;
        const enabled = shortcut.when ? shortcut.when() : true;

        if (matchesKey && matchesCtrl && matchesShift && enabled) {
          if (shortcut.preventDefault) e.preventDefault();
          shortcut.run();
          break;
        }
      }
    },
    [
      activeLayer,
      allowLayerToggle,
      canvas.panMode,
      canvas.zoom,
      cursorCell,
      addTextSymbolAtCursor,
      deleteHighlightedLines,
      deleteSymbolAtCursor,
      highlightedLineIds.length,
      moveCursorByDelta,
      redo,
      setActiveLayer,
      setPan,
      setPanMode,
      setToolSettings,
      setZoom,
      toolSettings.color,
      toolSettings.secondaryColor,
      toolSettings.currentTool,
      toolSettings.symbolSubMode,
      undo,
      removeSelectedAnnotations,
    ]
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);
}
