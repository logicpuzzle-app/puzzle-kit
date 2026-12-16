import { gridCellAt } from '../../utils/gridReferences';
import React, { useMemo } from 'react';
import { triangleColumns } from '../../utils/triangleLayout';
import { GridConfig } from '../../types';
import {
  getHexVertices,
  getTriangleVertices,
  getPyramidVertices,
  getPyramidRowCols,
} from '../../utils/hexGridUtils';

interface NonSquareGridProps {
  grid: GridConfig;
  children?: React.ReactNode;
}

/** Reuse the same paths for the fill and stroke when an image separates them. */
function CellPaths({ grid, cells, children }: NonSquareGridProps & { cells: React.ReactNode }) {
  if (!children) return <g fill={grid.backgroundColor} stroke={grid.gridColor}>{cells}</g>;
  return (
    <>
      <g fill={grid.backgroundColor} stroke="none">{cells}</g>
      {children}
      <g fill="none" stroke={grid.gridColor}>{cells}</g>
    </>
  );
}

export const HexGrid: React.FC<NonSquareGridProps> = ({ grid, children }) => {
  const {
    rows,
    cols,
    showGrid,
    frameStyle,
    frameColor,
  } = grid;

  const cells = useMemo(() => {
    if (!showGrid) return null;

    const elements: React.ReactElement[] = [];

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const cell = gridCellAt(grid, row, col);
        if (cell === undefined) continue;
        const vertices = getHexVertices(row, col, grid);
        const pathData = vertices
          .map((v, i) => `${i === 0 ? 'M' : 'L'} ${v.x} ${v.y}`)
          .join(' ') + ' Z';

        elements.push(
          <path
            key={cell}
            d={pathData}
            strokeWidth={1}
          />
        );
      }
    }

    return elements;
  }, [rows, cols, grid, showGrid]);

  // Outer frame for hex grid
  const outerFrame = useMemo(() => {
    if (frameStyle === 'none') return null;

    // Calculate bounding box of all hexes
    const allVertices: { x: number; y: number }[] = [];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        allVertices.push(...getHexVertices(row, col, grid));
      }
    }

    if (allVertices.length === 0) return null;

    const minX = Math.min(...allVertices.map(v => v.x));
    const maxX = Math.max(...allVertices.map(v => v.x));
    const minY = Math.min(...allVertices.map(v => v.y));
    const maxY = Math.max(...allVertices.map(v => v.y));

    const strokeWidth = frameStyle === 'thick' ? 4 : 2;

    return (
      <rect
        x={minX - 2}
        y={minY - 2}
        width={maxX - minX + 4}
        height={maxY - minY + 4}
        fill="none"
        stroke={frameColor}
        strokeWidth={strokeWidth}
      />
    );
  }, [rows, cols, grid, frameStyle, frameColor]);

  return (
    <g className="grid-layer hex-grid">
      <CellPaths grid={grid} cells={cells}>{children}</CellPaths>
      {outerFrame}
    </g>
  );
};

export const TriangleGrid: React.FC<NonSquareGridProps> = ({ grid, children }) => {
  const {
    rows,
    showGrid,
    frameStyle,
    frameColor,
  } = grid;

  const triColsPerRow = triangleColumns(grid, 'pair');

  const cells = useMemo(() => {
    if (!showGrid) return null;

    const elements: React.ReactElement[] = [];

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < triColsPerRow; col++) {
        const cell = gridCellAt(grid, row, col);
        if (cell === undefined) continue;
        const vertices = getTriangleVertices(row, col, grid);
        const pathData = vertices
          .map((v, i) => `${i === 0 ? 'M' : 'L'} ${v.x} ${v.y}`)
          .join(' ') + ' Z';

        elements.push(
          <path
            key={cell}
            d={pathData}
            strokeWidth={1}
          />
        );
      }
    }

    return elements;
  }, [rows, triColsPerRow, grid, showGrid]);

  // Outer frame
  const outerFrame = useMemo(() => {
    if (frameStyle === 'none') return null;

    const allVertices: { x: number; y: number }[] = [];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < triColsPerRow; col++) {
        allVertices.push(...getTriangleVertices(row, col, grid));
      }
    }

    if (allVertices.length === 0) return null;

    const minX = Math.min(...allVertices.map(v => v.x));
    const maxX = Math.max(...allVertices.map(v => v.x));
    const minY = Math.min(...allVertices.map(v => v.y));
    const maxY = Math.max(...allVertices.map(v => v.y));

    const strokeWidth = frameStyle === 'thick' ? 4 : 2;

    return (
      <rect
        x={minX - 2}
        y={minY - 2}
        width={maxX - minX + 4}
        height={maxY - minY + 4}
        fill="none"
        stroke={frameColor}
        strokeWidth={strokeWidth}
      />
    );
  }, [rows, triColsPerRow, grid, frameStyle, frameColor]);

  return (
    <g className="grid-layer triangle-grid">
      <CellPaths grid={grid} cells={cells}>{children}</CellPaths>
      {outerFrame}
    </g>
  );
};

export const PyramidGrid: React.FC<NonSquareGridProps> = ({ grid, children }) => {
  const {
    rows,
    showGrid,
    frameStyle,
    frameColor,
  } = grid;

  const cells = useMemo(() => {
    if (!showGrid) return null;

    const elements: React.ReactElement[] = [];

    for (let row = 0; row < rows; row++) {
      const colsInRow = getPyramidRowCols(row);
      for (let col = 0; col < colsInRow; col++) {
        const cell = gridCellAt(grid, row, col);
        if (cell === undefined) continue;
        const vertices = getPyramidVertices(row, col, grid);
        const pathData = vertices
          .map((v, i) => `${i === 0 ? 'M' : 'L'} ${v.x} ${v.y}`)
          .join(' ') + ' Z';

        elements.push(
          <path
            key={cell}
            d={pathData}
            strokeWidth={1}
          />
        );
      }
    }

    return elements;
  }, [rows, grid, showGrid]);

  // Outer frame - triangular shape
  const outerFrame = useMemo(() => {
    if (frameStyle === 'none') return null;

    const allVertices: { x: number; y: number }[] = [];
    for (let row = 0; row < rows; row++) {
      const colsInRow = getPyramidRowCols(row);
      for (let col = 0; col < colsInRow; col++) {
        allVertices.push(...getPyramidVertices(row, col, grid));
      }
    }

    if (allVertices.length === 0) return null;

    const minX = Math.min(...allVertices.map(v => v.x));
    const maxX = Math.max(...allVertices.map(v => v.x));
    const minY = Math.min(...allVertices.map(v => v.y));
    const maxY = Math.max(...allVertices.map(v => v.y));

    const strokeWidth = frameStyle === 'thick' ? 4 : 2;

    // For pyramid, draw a triangular frame
    const centerX = (minX + maxX) / 2;

    return (
      <polygon
        points={`${centerX},${minY - 4} ${maxX + 4},${maxY + 4} ${minX - 4},${maxY + 4}`}
        fill="none"
        stroke={frameColor}
        strokeWidth={strokeWidth}
      />
    );
  }, [rows, grid, frameStyle, frameColor]);

  return (
    <g className="grid-layer pyramid-grid">
      <CellPaths grid={grid} cells={cells}>{children}</CellPaths>
      {outerFrame}
    </g>
  );
};
