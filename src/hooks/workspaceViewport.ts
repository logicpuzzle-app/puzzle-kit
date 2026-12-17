type Size = { width: number; height: number };
export type BoardView = { zoom: number; panX: number; panY: number };
export type BoardFrame = Size & { fit: BoardView };

function fit({ width, height }: Size, board: Size) {
  const zoom = Math.max(0.1, Math.min(1, width / board.width, height / board.height));
  return { zoom, panX: (width - board.width * zoom) / 2, panY: (height - board.height * zoom) / 2 };
}

/** Measure the zoom controls inside this canvas. Keep the entire drawing
 * area when the centered board already clears them. */
export function boardFrame(space: Size, board: Size, controls?: { left: number; top: number }): BoardFrame | undefined {
  const { width, height } = space;
  if (![width, height, board.width, board.height].every(n => Number.isFinite(n) && n > 0)) return;
  let next = fit(space, board);
  const gap = 4;
  if (controls && controls.top > gap && width - next.panX > controls.left - gap &&
      height - next.panY > controls.top - gap) {
    // When the full scale fits beside the toolbar, move only as far
    // left as necessary. A short viewport may have very little space
    // above the toolbar even though it has room on the left.
    const beside = controls.left - gap - board.width * next.zoom;
    next = beside >= 0 ? { ...next, panX: beside } :
      fit({ width, height: controls.top - gap }, board);
  }
  return { width, height, fit: next };
}

export function sameView(a: BoardView, b: BoardView) {
  return a.zoom === b.zoom && a.panX === b.panX && a.panY === b.panY;
}

/** While fitted, follow the available area. After a manual zoom or pan,
 * retain the user's scale and the board point at the center of the canvas. */
export function viewAfterResize(view: BoardView, next: BoardFrame, previous?: BoardFrame): BoardView {
  if (!previous || sameView(previous.fit, view)) return next.fit;
  return {
    zoom: view.zoom,
    panX: view.panX + (next.width - previous.width) / 2,
    panY: view.panY + (next.height - previous.height) / 2,
  };
}
