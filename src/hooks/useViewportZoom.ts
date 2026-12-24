import { useCallback } from 'react';
import { usePuzzleStoreApi } from '../store/puzzleStoreContext';
import { getBoardLayout } from '../utils/boardLayout';
import { canvasRenderState } from './useCanvasRenderState';

type Viewport = { zoom: number; panX: number; panY: number };

/** Keep the same logical point below the anchor after clamping the scale. */
export function anchoredZoom(view: Viewport, factor: number, x: number, y: number): Viewport {
  const zoom = Math.max(0.1, Math.min(5, view.zoom * factor));
  if (zoom === view.zoom || !Number.isFinite(zoom)) return view;
  const ratio = zoom / view.zoom;
  return { zoom, panX: x - (x - view.panX) * ratio, panY: y - (y - view.panY) * ratio };
}

/** Measure the displayed canvas for this workspace, even after a resize or
 * layer switch. Set zoom and pan in one notification so hit tests agree. */
export function useViewportZoom(svgRef: React.RefObject<SVGSVGElement | null>) {
  const store = usePuzzleStoreApi();
  return useCallback((factor?: number, pointer?: { clientX: number; clientY: number }) => {
    const bounds = svgRef.current?.getBoundingClientRect();
    if (!bounds || !bounds.width || !bounds.height) return;
    const state = store.getState();
    const { canvas, setCanvasState } = state;
    if (factor === undefined) {
      const { grid, topology, useTopology } = canvasRenderState(state);
      const { width, height } = getBoardLayout(grid, topology, useTopology);
      const panX = (bounds.width - width) / 2;
      const panY = (bounds.height - height) / 2;
      if (canvas.zoom !== 1 || canvas.panX !== panX || canvas.panY !== panY)
        setCanvasState({ zoom: 1, panX, panY });
      return;
    }
    const x = pointer ? pointer.clientX - bounds.left : bounds.width / 2;
    const y = pointer ? pointer.clientY - bounds.top : bounds.height / 2;
    const next = anchoredZoom(canvas, factor, x, y);
    if (next !== canvas) setCanvasState(next);
  }, [store, svgRef]);
}
