//! Direct picks on an unedited rectangular lattice. Coordinates include
//! margins. Only a cell's logical row/column subtract the top and left margins.
//! No entity IDs or annotation keys cross this boundary.

#[derive(Clone, Copy)]
struct Rect {
    rows: f64,
    cols: f64,
    size: f64,
    pad: f64,
    top: f64,
    right: f64,
    bottom: f64,
    left: f64,
}

fn integer(n: f64) -> bool {
    n.is_finite() && n.fract() == 0. && n.abs() <= i32::MAX as f64
}

// Free coordinate snapping has no board target. Keep the existing positive
// half-step rounding here, even outside the board.
fn rounded(n: f64) -> f64 {
    let low = n.floor();
    if n - low < 0.5 { low } else { low + 1. }
}

impl Rect {
    fn new(data: &[u8]) -> Option<Self> {
        let mut fields = [0.; 8];
        if data.len() != fields.len() * 8 {
            return None;
        }
        for (dst, bytes) in fields.iter_mut().zip(data.as_chunks::<8>().0) {
            *dst = f64::from_le_bytes(*bytes);
        }
        let [rows, cols, size, pad, top, right, bottom, left] = fields;
        if ![rows, cols, top, right, bottom, left]
            .into_iter()
            .all(|n| integer(n) && n >= 0.)
            || rows == 0.
            || cols == 0.
            || !size.is_finite()
            || size <= 0.
            || !pad.is_finite()
        {
            return None;
        }
        let grid = Self {
            rows,
            cols,
            size,
            pad,
            top,
            right,
            bottom,
            left,
        };
        let (h, w) = grid.extent();
        (integer(h)
            && integer(w)
            && (grid.pad + size * h).is_finite()
            && (grid.pad + size * w).is_finite())
        .then_some(grid)
    }

    fn extent(self) -> (f64, f64) {
        (
            self.rows + self.top + self.bottom,
            self.cols + self.left + self.right,
        )
    }

    fn edge(self, x: f64, y: f64, radius: f64) -> Option<Vec<f64>> {
        let (h, w) = self.extent();
        let mut nearest = None;
        let mut best_squared = f64::INFINITY;
        for (axis, dx, dy) in [(0., 0.5, 0.), (1., 0., 0.5)] {
            let (r, c) = (y - dy, x - dx);
            // No more than eight possible midpoints. Iterating floor and
            // floor+1 blindly would duplicate exact points or add false ties.
            let pair = |n: f64| [n.floor(), n.ceil()];
            for (i, row) in pair(r).into_iter().enumerate() {
                if row < 0. || row + 2. * dy > h || i == 1 && r == row {
                    continue;
                }
                for (j, col) in pair(c).into_iter().enumerate() {
                    if col < 0. || col + 2. * dx > w || j == 1 && c == col {
                        continue;
                    }
                    // Each delta lies in [-1, 1]. Compare squares in cell
                    // units and convert only the nearest distance to pixels.
                    let (a, b) = (row - r, col - c);
                    let squared = a * a + b * b;
                    if squared < best_squared {
                        best_squared = squared;
                        nearest = Some([row, col, axis]);
                    } else if squared == best_squared {
                        nearest = None;
                    }
                }
            }
        }
        let selected = nearest?;
        (self.size * best_squared.sqrt() <= radius).then(|| Vec::from(selected))
    }

    fn neighbors(self, row: f64, col: f64, diagonal: bool) -> Option<Vec<f64>> {
        if !integer(row) || !integer(col) {
            return None;
        }
        let offsets = if diagonal {
            [(-1., -1.), (-1., 1.), (1., -1.), (1., 1.)]
        } else {
            [(-1., 0.), (1., 0.), (0., -1.), (0., 1.)]
        };
        let mut result = Vec::with_capacity(8);
        for (dr, dc) in offsets {
            let (r, c) = (row + dr, col + dc);
            if r >= 0. && r < self.rows && c >= 0. && c < self.cols {
                result.extend([r, c]);
            }
        }
        Some(result)
    }
}

/// Rectangular input ABI. For neighbours x and y are logical column and
/// row. Pointer operations take SVG coordinates. No hit or malformed input
/// returns None. A result never outlives the current request.
pub fn grid_sample(kind: u32, at: [f64; 2], radius: f64, data: &[u8]) -> Option<Vec<f64>> {
    let g = Rect::new(data)?;
    let [px, py] = at;
    if !px.is_finite() || !py.is_finite() || radius.is_nan() || radius < 0. {
        return None;
    }
    let (h, w) = g.extent();
    if kind == 4 {
        return (px >= g.pad
            && py >= g.pad
            && px <= g.pad + w * g.size
            && py <= g.pad + h * g.size)
            .then(|| vec![1.]);
    }
    if kind == 9 || kind == 10 {
        return g.neighbors(py, px, kind == 10);
    }
    let (x, y) = ((px - g.pad) / g.size, (py - g.pad) / g.size);
    if !integer(x.floor()) || !integer(y.floor()) {
        return None;
    }
    match kind {
        0 | 1 => {
            let (r, c) = (y.floor(), x.floor());
            let (row, col) = (r - g.top, c - g.left);
            let inside = if kind == 1 {
                r >= 0. && r < h && c >= 0. && c < w
            } else {
                row >= 0. && row < g.rows && col >= 0. && col < g.cols
            };
            inside.then(|| vec![row, col])
        }
        2 => {
            let (row, col) = (rounded(y), rounded(x));
            // Selecting an entity needs a unique candidate. Exactly halfway
            // between two live vertices there is no usable vertex.
            let ambiguous = |v: f64, end: f64| v >= 0. && v < end && v.fract() == 0.5;
            if row < 0. || row > h || col < 0. || col > w || ambiguous(x, w) || ambiguous(y, h) {
                return None;
            }
            let dx = px - (g.pad + col * g.size);
            let dy = py - (g.pad + row * g.size);
            (dx.hypot(dy) <= radius).then(|| vec![row, col])
        }
        3 => g.edge(x, y, radius),
        5 => Some(vec![y.floor() - g.top, x.floor() - g.left]),
        6 => Some(vec![rounded(y), rounded(x)]),
        7 => Some(vec![rounded(y), x.floor()]),
        8 => Some(vec![y.floor(), rounded(x)]),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn pack(fields: &[f64]) -> Vec<u8> {
        fields.iter().flat_map(|v| v.to_le_bytes()).collect()
    }

    const RECT: [f64; 8] = [2., 3., 10., 5., 1., 2., 3., 1.];
    fn sample(kind: u32, x: f64, y: f64, r: f64) -> Option<Vec<f64>> {
        grid_sample(kind, [x, y], r, &pack(&RECT))
    }

    #[test]
    fn distinguishes_margins_and_the_closed_frame_from_half_open_cells() {
        assert_eq!(sample(0, 15., 15., 0.), Some(vec![0., 0.]));
        assert_eq!(sample(0, 5., 5., 0.), None);
        assert_eq!(sample(1, 5., 5., 0.), Some(vec![-1., -1.]));
        assert_eq!(sample(0, 45., 35., 0.), None);
        assert_eq!(sample(1, 45., 35., 0.), Some(vec![2., 3.]));
        assert_eq!(sample(1, 65., 65., 0.), None);
        assert_eq!(sample(4, 65., 65., 0.), Some(vec![1.]));
        assert_eq!(sample(4, 65.01, 65., 0.), None);
        assert_eq!(sample(2, 65., 65., 0.), Some(vec![6., 6.]));
    }

    #[test]
    fn radius_is_inclusive_and_ambiguous_picks_never_select_an_id() {
        assert_eq!(sample(2, 8., 9., 5.), Some(vec![0., 0.]));
        assert_eq!(sample(2, 8., 9., 4.99), None);
        assert_eq!(sample(2, 10., 5., 8.), None);
        assert_eq!(sample(3, 5., 5., 6.), None);
        assert_eq!(sample(3, 10., 5., 0.), Some(vec![0., 0., 0.]));
        assert_eq!(sample(3, 5., 10., 0.), Some(vec![0., 0., 1.]));
        assert_eq!(sample(3, 10., 65., 1.), Some(vec![6., 0., 0.]));
        assert_eq!(sample(3, 65., 10., 1.), Some(vec![0., 6., 1.]));
        assert_eq!(sample(3, 11., 5., 1.), Some(vec![0., 0., 0.]));
        assert_eq!(sample(3, 11., 5., 0.99), None);
    }

    #[test]
    fn snapping_keeps_coordinates_even_outside_the_grid() {
        assert_eq!(sample(5, 5., 5., 0.), Some(vec![-1., -1.]));
        assert_eq!(sample(6, 10., -10., 0.), Some(vec![-1., 1.]));
        assert_eq!(sample(7, 11., 12., 0.), Some(vec![1., 0.]));
        assert_eq!(sample(8, 11., 12., 0.), Some(vec![0., 1.]));
    }

    #[test]
    fn neighbors_are_ordered_within_the_logical_grid() {
        assert_eq!(sample(9, 1., 0., 0.), Some(vec![1., 1., 0., 0., 0., 2.]));
        assert_eq!(sample(10, 1., 0., 0.), Some(vec![1., 0., 1., 2.]));
        assert_eq!(sample(9, 0.1, 0., 0.), None);
    }

    #[test]
    fn invalid_coordinates_and_shapes_fail_closed() {
        for fields in [
            &RECT[..7],
            &[0.; 8],
            &[1., 1., 0., 1., 1., 1., 1., 1.],
            &[1., 1., 2., 1., 0.1, 0., 0., 0.],
        ] {
            assert!(grid_sample(0, [5., 5.], 0., &pack(fields)).is_none());
        }
        assert!(sample(0, f64::NAN, 0., 0.).is_none());
        assert!(sample(1, 0., f64::INFINITY, 0.).is_none());
        assert!(sample(2, 0., 0., -1.).is_none());
        assert!(sample(11, 0., 0., 0.).is_none());
    }
}
