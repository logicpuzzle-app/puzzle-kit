import { shapedOutline } from '../../algorithms/shapedDrawing';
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

function OuterFrame({ shape, grid }: NonSquareGridProps & { shape: 'hex' | 'triangle' | 'pyramid' }) {
  if (grid.frameStyle === 'none') return null;
  const frame = shapedOutline(shape, grid);
  if (!frame) return null;
  const style = { fill: 'none', stroke: grid.frameColor, strokeWidth: grid.frameStyle === 'thick' ? 4 : 2 };
  return shape === 'pyramid'
    ? <polygon points={frame.join(' ')} {...style} />
    : <rect x={frame[0]} y={frame[1]} width={frame[2]} height={frame[3]} {...style} />;
}

export const HexGrid: React.FC<NonSquareGridProps> = ({ grid, children }) => {
  const {
    rows,
    cols,
    showGrid,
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

  return (
    <g className="grid-layer hex-grid">
      <CellPaths grid={grid} cells={cells}>{children}</CellPaths>
      <OuterFrame grid={grid} shape="hex" />
    </g>
  );
};

export const TriangleGrid: React.FC<NonSquareGridProps> = ({ grid, children }) => {
  const {
    rows,
    showGrid,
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

  return (
    <g className="grid-layer triangle-grid">
      <CellPaths grid={grid} cells={cells}>{children}</CellPaths>
      <OuterFrame grid={grid} shape="triangle" />
    </g>
  );
};

export const PyramidGrid: React.FC<NonSquareGridProps> = ({ grid, children }) => {
  const {
    rows,
    showGrid,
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

  return (
    <g className="grid-layer pyramid-grid">
      <CellPaths grid={grid} cells={cells}>{children}</CellPaths>
      <OuterFrame grid={grid} shape="pyramid" />
    </g>
  );
};
