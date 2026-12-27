import { entryProfile, fillProfile } from '../constraints/inputProfile';
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { FeedbackContext } from '../rule-kit/feedbackContext';
import { usePuzzleStore, usePuzzleStoreApi } from '../store/puzzleStoreContext';
import { workspaceFace } from '../constraints/helpers/faceMesh';
import { useBoardCentering } from './useBoardCentering';
import { boardFrame, sameView, viewAfterResize, type BoardFrame } from './workspaceViewport';

/** Embedded tools and the rule text can resize the canvas without changing
 * the window. A docked editor keypad also changes the available height. */
export function useBoardViewport(canvasWrapperRef: RefObject<HTMLDivElement | null>, temporary: boolean, recenter = true, docked = false) {
  const observeLayout = temporary || docked;
  const store = usePuzzleStoreApi();
  const guide = useContext(FeedbackContext)?.guide;
  const grid = usePuzzleStore(s => s.grid);
  const topology = usePuzzleStore(s => s.topology);
  const useTopology = usePuzzleStore(s => s.useTopology);
  const getCurrentZoom = useCallback(() => store.getState().canvas.zoom, [store]);
  const tool = usePuzzleStore(s => observeLayout ? s.toolSettings.currentTool : undefined);
  const layer = usePuzzleStore(s => observeLayout ? s.activeLayer : undefined);
  const zoomLimit = usePuzzleStore(s => temporary && ((s.workspaceBounds && !workspaceFace(s)) ||
    fillProfile(s.currentSchemaId) || entryProfile(s.currentSchemaId)) ? 1.5 : 1);
  const refresh = useRef<() => void>(undefined);
  const { setPan, setZoom } = store.getState();
  const { centerBoard, getBoardDimensions } = useBoardCentering({
    canvasWrapperRef, grid, topology, useTopology, setPan, setZoom, getCurrentZoom,
  });

  useEffect(() => {
    if (!observeLayout) centerBoard(true);
  }, [centerBoard, observeLayout]);

  useEffect(() => {
    if (observeLayout || !recenter) return;
    const resize = () => centerBoard(false);
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [centerBoard, recenter, observeLayout]);

  useLayoutEffect(() => {
    const wrapper = canvasWrapperRef.current;
    if (!observeLayout || !wrapper) return;
    const controls = wrapper.querySelector('[data-canvas-zoom]');
    let previous: BoardFrame | undefined;
    const update = () => {
      const area = wrapper.getBoundingClientRect();
      const bar = controls?.getBoundingClientRect();
      const next = boardFrame(area, getBoardDimensions(), bar && bar.width && bar.height
        ? { left: bar.left - area.left, top: bar.top - area.top } : undefined, zoomLimit);
      if (!next) return;
      const { canvas, setCanvasState } = store.getState();
      const view = viewAfterResize(canvas, next, previous);
      previous = next;
      if (!sameView(view, canvas)) setCanvasState(view);
    };
    refresh.current = update;
    update();
    // A native details toggle changes the canvas before the next frame.
    // ResizeObserver alone can leave the previous pan and zoom at that point.
    const details = guide?.current;
    const toggle = details && typeof MutationObserver !== 'undefined' ? new MutationObserver(update) : undefined;
    if (details) toggle?.observe(details, { attributes: true, attributeFilter: ['open'] });
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(update);
    if (observer) {
      observer.observe(wrapper);
      if (controls) observer.observe(controls);
    } else {
      window.addEventListener('resize', update);
    }
    return () => {
      refresh.current = undefined;
      toggle?.disconnect();
      if (observer) observer.disconnect();
      else window.removeEventListener('resize', update);
    };
  }, [canvasWrapperRef, getBoardDimensions, guide, observeLayout, store, zoomLimit]);

  // An inline number pad can disappear when the tool changes. Reconcile
  // the board before the next input, using the same frame history as the
  // observer so a manual zoom or pan is preserved.
  useLayoutEffect(() => {
    refresh.current?.();
  }, [tool, layer]);
}
