import { useViewportZoom } from './useViewportZoom';
import { isTextInputTarget } from '../utils/textInputTarget';
/**
 * useZoomPan - Hook for handling zoom and pan interactions
 */

import { useCallback, useEffect } from 'react';
import { usePuzzleStore } from '../store/puzzleStoreContext';

interface UseZoomPanOptions {
  svgRef: React.RefObject<SVGSVGElement | null>;
}

export function useZoomPan({ svgRef }: UseZoomPanOptions) {
  const { canvas, setPan } = usePuzzleStore();
  const zoom = useViewportZoom(svgRef);

  // Wheel handler (zoom/pan)
  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      e.preventDefault();

      if (e.ctrlKey || e.metaKey) {
        zoom(e.deltaY > 0 ? 0.9 : 1.1, e);
      } else {
        // Pan
        setPan(canvas.panX - e.deltaX, canvas.panY - e.deltaY);
      }
    },
    [canvas.panX, canvas.panY, setPan, zoom]
  );

  // Only the mounted canvas knows its viewport. Keep the shortcuts here
  // so the application shell cannot also apply the same keystroke.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || isTextInputTarget(e.target) || !(e.ctrlKey || e.metaKey)) return;
      if (!['=', '+', '-', '0'].includes(e.key)) return;
      e.preventDefault();
      zoom(e.key === '0' ? undefined : e.key === '-' ? 1 / 1.2 : 1.2);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [zoom]);

  return { handleWheel };
}
