import { WindowLines } from './grid/WindowLines';
import React from 'react';
import { useCanvasRenderState } from '../../hooks/useCanvasRenderState';
import { HexGrid, TriangleGrid, PyramidGrid } from './HexGrid';
import { SquareGrid, SquareGridBackground, SquareGridLines } from './SquareGrid';
import { TopologyGrid, TopologyGridBackground, TopologyGridLines } from './TopologyGrid';

// Re-export DisabledCellsOverlay for backwards compatibility
export { DisabledCellsOverlay } from './grid/DisabledCellsOverlay';

// Opacity for preview mode (dimmed grid)
const PREVIEW_OPACITY = 0.4;

interface GridBackgroundProps {
  children?: React.ReactNode;
}

/**
 * GridBackground - Renders only the grid background (cell fills)
 * Used to render surfaces between background and grid lines
 */
export const GridBackground: React.FC<GridBackgroundProps> = ({ children }) => {
  const { grid, useTopology, topology, previewTopology, previewGrid, workspaceRing, currentSchemaId } = useCanvasRenderState();
  // Use preview topology/grid if available
  const effectiveTopology = previewTopology ?? topology;
  const effectiveGrid = previewGrid ?? grid;
  const { gridType = 'square' } = effectiveGrid;
  const isPreview = previewTopology !== null;

  // Prefer topology-based rendering for non-rectangular grids
  const topologyPreferred =
    useTopology || gridType === 'pyramid' || gridType === 'iso' || gridType === 'penrose_P3';

  if (currentSchemaId === null && workspaceRing === 'inner-board-runs') {
    return <g opacity={isPreview ? PREVIEW_OPACITY : undefined}>
      <WindowLines grid={effectiveGrid} topology={topologyPreferred ? effectiveTopology : null} background />
      {children}
    </g>;
  }
  // Use topology-based background when enabled and topology available
  if (topologyPreferred && effectiveTopology) {
    const content = <TopologyGridBackground topology={effectiveTopology}>{children}</TopologyGridBackground>;
    return isPreview ? <g opacity={PREVIEW_OPACITY}>{content}</g> : content;
  }

  // Non-square grids handle their own background
  if (gridType !== 'square') {
    return <>{children}</>;
  }

  const content = <SquareGridBackground>{children}</SquareGridBackground>;
  return isPreview ? <g opacity={PREVIEW_OPACITY}>{content}</g> : content;
};

/**
 * GridLines - Renders grid lines and frame (without background)
 */
export const GridLines: React.FC = () => {
  const { grid, useTopology, topology, previewTopology, previewGrid, workspaceRing, currentSchemaId } = useCanvasRenderState();
  // Use preview topology/grid if available
  const effectiveTopology = previewTopology ?? topology;
  const effectiveGrid = previewGrid ?? grid;
  const { gridType = 'square' } = effectiveGrid;
  const isPreview = previewTopology !== null;

  // Prefer topology-based rendering for non-rectangular grids
  const topologyPreferred =
    useTopology || gridType === 'pyramid' || gridType === 'iso' || gridType === 'penrose_P3';

  if (currentSchemaId === null && workspaceRing === 'inner-board-runs') {
    const lines = <WindowLines grid={effectiveGrid} topology={topologyPreferred ? effectiveTopology : null} />;
    return isPreview ? <g opacity={PREVIEW_OPACITY}>{lines}</g> : lines;
  }
  // Use topology-based lines when enabled and topology available
  if (topologyPreferred && effectiveTopology) {
    const content = <TopologyGridLines topology={effectiveTopology} grid={effectiveGrid} />;
    return isPreview ? <g opacity={PREVIEW_OPACITY}>{content}</g> : content;
  }

  // Non-square grids - no lines here (handled by HexGrid etc.)
  if (gridType !== 'square') {
    return null;
  }

  const content = <SquareGridLines />;
  return isPreview ? <g opacity={PREVIEW_OPACITY}>{content}</g> : content;
};

/**
 * Grid - Full grid component (background + lines + frame)
 */
export const Grid: React.FC<GridBackgroundProps> = ({ children }) => {
  const { grid, useTopology, topology, previewTopology, previewGrid } = useCanvasRenderState();
  // Use preview topology/grid if available
  const effectiveTopology = previewTopology ?? topology;
  const effectiveGrid = previewGrid ?? grid;
  const { gridType = 'square' } = effectiveGrid;
  const isPreview = previewTopology !== null;

  // For pyramid/iso, force topology rendering if available
  const topologyPreferred =
    useTopology || gridType === 'pyramid' || gridType === 'iso' || gridType === 'penrose_P3';

  // Prefer topology-based rendering when enabled and topology available
  if (topologyPreferred && effectiveTopology) {
    const content = <TopologyGrid topology={effectiveTopology} grid={effectiveGrid}>{children}</TopologyGrid>;
    return isPreview ? <g opacity={PREVIEW_OPACITY}>{content}</g> : content;
  }

  // Render non-square grid types
  let content: React.ReactElement;
  if (gridType === 'hex') {
    content = <HexGrid grid={effectiveGrid}>{children}</HexGrid>;
  } else if (gridType === 'triangle') {
    content = <TriangleGrid grid={effectiveGrid}>{children}</TriangleGrid>;
  } else if (gridType === 'pyramid') {
    content = <PyramidGrid grid={effectiveGrid}>{children}</PyramidGrid>;
  } else {
    // Use square grid
    content = <SquareGrid />;
  }

  return isPreview ? <g opacity={PREVIEW_OPACITY}>{content}</g> : content;
};
