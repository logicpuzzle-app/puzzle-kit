type Size = { width: number; height: number };
export type BoardView = { zoom: number; panX: number; panY: number };
export type BoardFrame = Size & { fit: BoardView };

function fit({ width, height }: Size, board: Size, limit: number) {
  const zoom = Math.max(0.1, Math.min(limit, width / board.width, height / board.height));
  return { zoom, panX: (width - board.width * zoom) / 2, panY: (height - board.height * zoom) / 2 };
}

/** Measure the zoom controls inside this canvas. Keep the entire drawing
 * area when the centered board already clears them. */
export function boardFrame(space: Size, board: Size, controls?: { left: number; top: number }, limit = 1): BoardFrame | undefined {
  const { width, height } = space;
  if (![width, height, board.width, board.height, limit].every(n => Number.isFinite(n) && n > 0)) return;
  let next = fit(space, board, limit);
  const gap = 4;
  if (controls && controls.top > gap && width - next.panX > controls.left - gap &&
      height - next.panY > controls.top - gap) {
    // When the full scale fits beside the toolbar, move only as far
    // left as necessary. A short viewport may have very little space
    // above the toolbar even though it has room on the left.
    const beside = controls.left - gap - board.width * next.zoom;
    if (beside >= 0) {
      next = { ...next, panX: beside };
    } else {
      const above = fit({ width, height: controls.top - gap }, board, limit);
      // Enlarging a board can bring it into contact with the toolbar.
      // Never trade a usable full-size view on the left for a smaller one.
      const left = fit({ width: controls.left - gap, height }, board, limit);
      next = left.zoom >= 1 && left.zoom > above.zoom ? left : above;
    }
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
