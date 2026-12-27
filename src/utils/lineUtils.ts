/**
 * Line utility functions - common helpers for line operations
 * Extracted from useLineToolHandler for reusability and testability
 */

import { orderedTarget } from '../algorithms/grid.js';
import { algorithm } from '../algorithms/runtime.js';
import { getEdgeBetweenVertices } from './gridTopology';
import { gridEdgeAt, gridEndpoints } from './gridReferences';
import { getVertexIndexById, getCellIndexById } from './gridUtils';
import type { ResolveContext } from './pointResolver';
import type { LineStyle, LineThickness, Point } from '../types';

/**
 * Action to take on a line element
 */
export type LineAction = 'add' | 'remove' | 'replace' | 'skip';

/**
 * Line style properties
 */
export interface LineStyleProps {
  style: LineStyle;
  thickness: LineThickness;
  color: string;
}

/**
 * Determine what action to take based on existing line and input state
 *
 * Logic table:
 * | Shift | Existing | Same Color | Action  |
 * |-------|----------|------------|---------|
 * | true  | yes      | -          | remove  |
 * | true  | no       | -          | skip    |
 * | false | yes      | yes        | remove  |
 * | false | yes      | no         | replace |
 * | false | no       | -          | add     |
 *
 * @param isShiftKey - Whether shift key is pressed
 * @param existingColor - Color of existing line, or null if no line exists
 * @param targetColor - Color we want to draw with
 * @returns The action to take
 */
export function determineLineAction(
  isShiftKey: boolean,
  existingColor: string | null,
  targetColor: string
): LineAction {
  const hasExisting = existingColor !== null;
  const sameColor = existingColor === targetColor;

  if (isShiftKey) {
    return hasExisting ? 'remove' : 'skip';
  }

  if (hasExisting) {
    return sameColor ? 'remove' : 'replace';
  }

  return 'add';
}

/**
 * Determine fill mode for drag operation based on first segment
 * This is called once at the start of a drag to set the mode for the entire drag
 *
 * @param isShiftKey - Whether shift key is pressed
 * @param existingColor - Color of existing line at first segment, or null
 * @param targetColor - Color we want to draw with
 * @returns 'draw' or 'erase' mode
 */
export function determineFillMode(
  isShiftKey: boolean,
  existingColor: string | null,
  targetColor: string
): 'draw' | 'erase' {
  if (isShiftKey) {
    return 'erase';
  }
  if (existingColor === targetColor) {
    return 'erase';
  }
  return 'draw';
}

/**
 * Determine action for a segment during drag based on fill mode
 *
 * @param fillMode - Current fill mode ('draw' or 'erase')
 * @param isShiftKey - Whether shift key is pressed
 * @param existingColor - Color of existing line, or null if no line exists
 * @param targetColor - Color we want to draw with
 * @returns The action to take
 */
export function determineSegmentAction(
  fillMode: 'draw' | 'erase',
  isShiftKey: boolean,
  existingColor: string | null,
  targetColor: string
): LineAction {
  const hasExisting = existingColor !== null;

  if (fillMode === 'erase') {
    // Erase mode: only remove lines
    if (!hasExisting) return 'skip';
    // Remove if shift (any color) or same color
    if (isShiftKey || existingColor === targetColor) {
      return 'remove';
    }
    return 'skip';
  }

  // Draw mode: add or replace lines
  if (!hasExisting) {
    return 'add';
  }
  if (existingColor !== targetColor) {
    return 'replace';
  }
  // Same color already exists in draw mode - skip
  return 'skip';
}

/**
 * Create line style props from tool settings
 *
 * @param style - Line style
 * @param thickness - Line thickness
 * @param color - Line color
 * @returns LineStyleProps object
 */
export function createLineStyle(
  style: LineStyle,
  thickness: LineThickness,
  color: string
): LineStyleProps {
  return { style, thickness, color };
}

/**
 * Get color to use based on click type
 *
 * @param primaryColor - Primary color from tool settings
 * @param secondaryColor - Secondary color from tool settings
 * @param isRightClick - Whether it's a right click
 * @returns The color to use
 */
export function getClickColor(
  primaryColor: string,
  secondaryColor: string,
  isRightClick: boolean
): string {
  return isRightClick ? secondaryColor : primaryColor;
}

/** A clue between cells cannot be painted on the outer frame or over a void. */
export function isInteriorEdge(start: string, end: string, ctx: ResolveContext): boolean {
  const { grid, topology, useTopology } = ctx;
  const active = (id: string) => !grid.disabledCells?.includes(id) && !grid.voidCells?.includes(id)
    && !grid.outboardCells?.includes(id);
  if (useTopology) {
    if (!topology) return false;
    const id = getEdgeBetweenVertices(topology, start, end);
    const cells = id == null ? undefined : topology.edges.get(id)?.adjacentCells;
    return !!cells && cells.length === 2 && cells[0] !== cells[1] && cells.every(key =>
      active(key) && topology.cells.has(key) && !topology.cells.get(key)!.outboard);
  }
  const a = getVertexIndexById(start, grid), b = getVertexIndexById(end, grid);
  if (!a || !b || Math.abs(a.row - b.row) + Math.abs(a.col - b.col) !== 1) return false;
  const r = Math.min(a.row, b.row), c = Math.min(a.col, b.col);
  const id = gridEdgeAt(grid, a.row === b.row ? 'h' : 'v', r, c);
  if (id === undefined) return false;
  return gridEndpoints(grid, id, 'cell')?.every(key => {
    const cell = getCellIndexById(key, grid);
    return active(key) && !!cell && cell.row >= 0 && cell.col >= 0 && cell.row < grid.rows && cell.col < grid.cols;
  }) ?? false;
}

/** Check a connection on the supplied board. Callers without board
 * context cannot establish adjacency from two strings. */
export function areVerticesOrthogonallyAdjacent(
  startId: string, endId: string, context?: ResolveContext,
): boolean {
  if (!context) return false;
  if (context.useTopology) {
    return !!context.topology && getEdgeBetweenVertices(context.topology, startId, endId) !== null;
  }
  const a = getVertexIndexById(startId, context.grid);
  const b = getVertexIndexById(endId, context.grid);
  return !!a && !!b && Math.abs(a.row - b.row) + Math.abs(a.col - b.col) === 1;
}

/**
 * Calculate distance between two points
 *
 * @param p1 - First point
 * @param p2 - Second point
 * @returns Euclidean distance
 */
export function pointDistance(
  p1: { x: number; y: number },
  p2: { x: number; y: number }
): number {
  return orderedTarget(p1, [{ position: p2 }], Infinity, 'inclusive')?.distance ?? Number.NaN;
}

/**
 * Minimum distance threshold for freehand line segments
 */
export const FREEHAND_MIN_DISTANCE = 5;

/**
 * Calculate the shortest distance from a point to a line segment
 *
 * @param point - The point to measure from
 * @param lineStart - Start of line segment
 * @param lineEnd - End of line segment
 * @returns The shortest distance from point to line segment
 */
export function pointToLineSegmentDistance(
  point: { x: number; y: number },
  lineStart: { x: number; y: number },
  lineEnd: { x: number; y: number }
): number {
  return algorithm<number>({ segments: {
    distance: [[point.x, point.y], [[lineStart.x, lineStart.y], [lineEnd.x, lineEnd.y]]],
  } }) ?? Number.POSITIVE_INFINITY;
}

/** Return an index into exactly this list. All candidates are evaluated
 * together so a long drawing needs one WebAssembly call per hit test. */
export function nearestSegment(point: Point, limit: number, lines: [Point, Point][]) {
  if (!lines.length || !(limit > 0)) return null;
  const hit = algorithm<{ nearest: number | null }>({ segments: {
    nearest: { point: [point.x, point.y], limit,
      lines: lines.map(([a,b]) => [[a.x,a.y],[b.x,b.y]]),
    },
  } });
  return hit?.nearest ?? null;
}

/**
 * Execute a line action (add, remove, replace, skip)
 *
 * @param action - The action to take
 * @param addFn - Function to add an element (returns the ID of added element)
 * @param removeFn - Function to remove an element
 * @param existingId - ID of existing element (required for remove/replace)
 * @param newElement - New element data (required for add/replace)
 * @returns The ID of the added/replaced element, or null if removed/skipped
 */
export function executeLineAction<T>(
  action: LineAction,
  addFn: (element: T) => string,
  removeFn: (id: string) => void,
  existingId: string | undefined,
  newElement: T | undefined
): string | null {
  switch (action) {
    case 'remove':
      if (existingId) removeFn(existingId);
      return null;
    case 'replace':
      if (existingId) removeFn(existingId);
      if (newElement) return addFn(newElement);
      return null;
    case 'add':
      if (newElement) return addFn(newElement);
      return null;
    // 'skip' - do nothing
    default:
      return null;
  }
}

/**
 * Determine arrow direction based on draw order and endpoint normalization.
 *
 * When a line is created, from/to are normalized (sorted lexicographically).
 * This function determines whether the user drew in the same direction
 * as the normalized order ('forward') or opposite ('backward').
 *
 * @param drawnFrom - The point where user started drawing
 * @param drawnTo - The point where user ended drawing
 * @param normalizedFrom - The normalized 'from' endpoint (smaller lexicographically)
 * @param normalizedTo - The normalized 'to' endpoint (larger lexicographically)
 * @param baseDirection - The base arrow direction setting ('forward' or 'backward')
 * @returns The effective arrow direction for this line
 */
export function calculateArrowDirection(
  drawnFrom: string,
  drawnTo: string,
  normalizedFrom: string,
  normalizedTo: string,
  baseDirection: 'forward' | 'backward' = 'forward'
): 'forward' | 'backward' {
  // Check if the draw order matches the normalized order
  const drawMatchesNormalized = drawnFrom === normalizedFrom && drawnTo === normalizedTo;

  // If draw order matches normalized order:
  //   - baseDirection 'forward' means arrow points from->to (forward)
  //   - baseDirection 'backward' means arrow points to->from (backward)
  // If draw order is reversed from normalized order:
  //   - baseDirection 'forward' means we want arrow in draw direction, which is normalized backward
  //   - baseDirection 'backward' means we want arrow opposite to draw direction, which is normalized forward

  if (drawMatchesNormalized) {
    return baseDirection;
  } else {
    // Flip the direction since draw order was opposite to normalized order
    return baseDirection === 'forward' ? 'backward' : 'forward';
  }
}
