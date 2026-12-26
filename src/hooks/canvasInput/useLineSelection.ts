import { resolveLinePoints } from '../../utils/lineReferences';
import { useCallback, useRef } from 'react';
import type { GridConfig, LineElement, Point, PuzzleState } from '../../types';
import type { ResolveContext } from '../../utils/pointResolver';
import type { GridTopology } from '../../utils/gridTopology';
import { nearestSegment } from '../../utils/lineUtils';
import { toDataLayer } from '../../types';

function freePoints(line: LineElement): [Point, Point] | null {
  const { fromX, fromY, toX, toY } = line;
  if (!line.isFree || fromX === undefined || fromY === undefined ||
      toX === undefined || toY === undefined || ![fromX, fromY, toX, toY].every(Number.isFinite))
    return null;
  return [{ x: fromX, y: fromY }, { x: toX, y: toY }];
}

function endpoints(line: LineElement, context: ResolveContext): [Point, Point] | null {
  if (line.isFree) return freePoints(line);
  const pair = resolveLinePoints(line, context);
  if (!pair) return null;
  const [{ position: a }, { position: b }] = pair;
  return [a.x, a.y, b.x, b.y].every(Number.isFinite) ? [a, b] : null;
}

interface LineSelectionOptions {
  grid: GridConfig;
  puzzle: PuzzleState;
  activeLayer: 'problem' | 'answer' | 'grid' | 'constraint';
  useTopology: boolean;
  topology: GridTopology | null;
  highlightedLineIds: string[];
  setHighlightedLineIds: (ids: string[]) => void;
}

export function useLineSelection({
  grid,
  puzzle,
  activeLayer,
  useTopology,
  topology,
  highlightedLineIds,
  setHighlightedLineIds,
}: LineSelectionOptions) {
  const mouseDownPointRef = useRef<Point | null>(null);

  const recordMouseDown = useCallback((point: Point) => {
    mouseDownPointRef.current = point;
  }, []);

  const resetMouseDown = useCallback(() => {
    mouseDownPointRef.current = null;
  }, []);

  const findNearestLineAtPoint = useCallback((point: Point, threshold: number): string | null => {
    const dataLayer = toDataLayer(activeLayer);
    const layerData = puzzle[dataLayer];
    const context = { grid, topology, useTopology };
    const records: string[] = [];
    const lines: [Point, Point][] = [];
    for (const [key, line] of Object.entries(layerData.lines)) {
      if (line.id !== key || line.layer !== dataLayer) continue;
      const pair = endpoints(line, context);
      if (!pair) continue;
      records.push(key);
      lines.push(pair);
    }
    const index = nearestSegment(point, threshold, lines);
    return index === null ? null : records[index] ?? null;
  }, [activeLayer, grid, puzzle, topology, useTopology]);

  const getLineSelectionIds = useCallback((lineId: string): string[] => {
    const dataLayer = toDataLayer(activeLayer);
    const layerLines = puzzle[dataLayer].lines;
    const line = layerLines[lineId];
    if (!line) return [lineId];
    if (line.isFree && line.strokeId) {
      return Object.entries(layerLines)
        .filter(([id, entry]) => entry.id === id && entry.layer === dataLayer &&
          entry.strokeId === line.strokeId && freePoints(entry) !== null)
        .map(([id]) => id);
    }
    return [lineId];
  }, [activeLayer, puzzle]);

  const handleMouseUp = useCallback((
    point: Point,
    options: {
      isLineCategory: boolean;
      isRightButton: boolean;
      lineWasDrawn: boolean;
      isMultiSelect: boolean;
    }
  ) => {
    const { isLineCategory, isRightButton, lineWasDrawn, isMultiSelect } = options;
    const downPoint = mouseDownPointRef.current;

    if (!isLineCategory || !downPoint) {
      resetMouseDown();
      return;
    }

    const dragDistance = Math.sqrt(
      Math.pow(point.x - downPoint.x, 2) +
      Math.pow(point.y - downPoint.y, 2)
    );

    const clickThreshold = grid.cellSize * 0.1;
    const wasClick = dragDistance < clickThreshold;

    if (wasClick && !lineWasDrawn && !isRightButton) {
      const lineThreshold = grid.cellSize * 0.3;
      const nearestLineId = findNearestLineAtPoint(point, lineThreshold);

      if (nearestLineId !== null) {
        const selectionIds = getLineSelectionIds(nearestLineId);
        const allSelected = selectionIds.every((id) => highlightedLineIds.includes(id));
        if (isMultiSelect) {
          if (allSelected) {
            setHighlightedLineIds(highlightedLineIds.filter((id) => !selectionIds.includes(id)));
          } else {
            const nextIds = selectionIds.filter((id) => !highlightedLineIds.includes(id));
            setHighlightedLineIds([...highlightedLineIds, ...nextIds]);
          }
        } else {
          if (allSelected && highlightedLineIds.length === selectionIds.length) {
            setHighlightedLineIds([]);
          } else {
            setHighlightedLineIds(selectionIds);
          }
        }
      } else if (!isMultiSelect && highlightedLineIds.length > 0) {
        setHighlightedLineIds([]);
      }
    }

    resetMouseDown();
  }, [
    findNearestLineAtPoint,
    getLineSelectionIds,
    grid.cellSize,
    highlightedLineIds,
    resetMouseDown,
    setHighlightedLineIds,
  ]);

  return {
    recordMouseDown,
    handleMouseUp,
    resetMouseDown,
  };
}
