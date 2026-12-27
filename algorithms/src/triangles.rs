//! Equilateral triangle helpers used by the public point API. The packed
//! pyramid has rows of 1, 3, 5, ... cells. It is distinct from the board
//! editor's staggered rows. All indices below address a fresh point list.

type Pair = [f64; 2];

fn up(pyramid: bool, [col, row]: Pair) -> bool {
    (if pyramid { col } else { col + row }) % 2. == 0.
}

fn column([x, y]: Pair, side: f64, parity: f64) -> f64 {
    let half = side / 2.;
    let strip = (x / half).floor();
    let u = (x - strip * half) / half;
    let v = y / (side * 3_f64.sqrt() / 2.);
    let diagonal = if up(false, [strip, parity]) {
        1. - v
    } else {
        v
    };
    // A diagonal shared by two triangles belongs to the right one.
    if u + 1e-10 >= diagonal {
        strip
    } else {
        strip - 1.
    }
}

#[derive(Clone, Copy)]
struct Triangles {
    pyramid: bool,
    width: f64,
    height: f64,
    border: f64,
    side: f64,
    altitude: f64,
}

impl Triangles {
    fn center(self, pos @ [col, row]: Pair) -> Pair {
        let half = self.side / 2.;
        let h = self.altitude;
        let (start_x, start_y) = if self.pyramid {
            (
                self.border * half + (self.height - 1. - row) * half,
                self.border * h + row * h,
            )
        } else {
            (0., row * h)
        };
        [
            start_x + col * half + half,
            start_y
                + h * if up(self.pyramid, pos) {
                    2. / 3.
                } else {
                    1. / 3.
                },
        ]
    }

    fn locate(self, [x, y]: Pair) -> Option<Vec<f64>> {
        let h = self.altitude;
        let (col, row) = if self.pyramid {
            let row = ((y - self.border * h) / h).floor();
            if row < 0. || row >= self.height {
                return None;
            }
            let half = self.side / 2.;
            let offset = (self.height - 1. - row) * half + self.border * half;
            let col = column([x - offset, y - (self.border + row) * h], self.side, 0.);
            if col < 0. || col >= row * 2. + 1. {
                return None;
            }
            (col, row)
        } else {
            let row = (y / h).floor();
            (column([x, y - row * h], self.side, row), row)
        };
        Some(vec![col, row, f64::from(up(self.pyramid, [col, row]))])
    }

    fn neighbors(self, pos @ [col, row]: Pair) -> impl Iterator<Item = Pair> {
        let width = if self.pyramid {
            2. * row + 1.
        } else {
            self.width
        };
        let offset = f64::from(self.pyramid);
        let vertical = if up(self.pyramid, pos) {
            (row < self.height - 1.).then_some([col + offset, row + 1.])
        } else {
            (row > 0. && (!self.pyramid || (col >= 1. && col - 1. < width - 2.)))
                .then_some([col - offset, row - 1.])
        };
        [
            (col > 0.).then_some([col - 1., row]),
            (col < width - 1.).then_some([col + 1., row]),
            vertical,
        ]
        .into_iter()
        .flatten()
    }
}

// Scalar operations use x=column, y=row or a pair of input pixels. Bulk
// operations fill one row per call. No JS-to-WASM call per point.
pub(crate) fn query(kind: u32, at @ [x, y]: Pair, side: f64, fields: [f64; 8]) -> Option<Vec<f64>> {
    let [shape, width, height, border, flag, x2, y2, reserved] = fields;
    if !matches!(shape, 0. | 1.)
        || reserved != 0.
        || !fields.iter().all(|n| n.is_finite())
        || !side.is_finite()
        || side <= 0.
    {
        return None;
    }
    let g = Triangles {
        pyramid: shape == 1.,
        width,
        height,
        border,
        side,
        altitude: side * (3_f64.sqrt() / 2.),
    };
    let out = match kind {
        20 => vec![column(at, side, flag)],
        21 => g.locate(at)?,
        22 => g.center(at).to_vec(),
        23 => {
            let h = match flag {
                1. => g.altitude,
                0. => -g.altitude,
                _ => return None,
            };
            vec![
                x,
                y - h * (2. / 3.),
                x - side / 2.,
                y + h / 3.,
                x + side / 2.,
                y + h / 3.,
            ]
        }
        24 => g.neighbors(at).flatten().collect(),
        25 => vec![(y2 - y).abs() + ((x2 - x).abs() / 2.).ceil()],
        26 => vec![f64::from(up(g.pyramid, at))],
        27 => vec![2. * y + 1., y * y + x],
        28 => {
            if x < 0. || height <= 0. || x >= height * height {
                return None;
            }
            let mut row = x.sqrt().floor();
            // sqrt can round up at the end of a long row.
            if row * row > x {
                row -= 1.;
            }
            vec![x - row * row, row]
        }
        29..=32 => g.layout(kind, y)?,
        _ => return None,
    };
    out.iter().all(|v| v.is_finite()).then_some(out)
}

impl Triangles {
    fn layout(self, kind: u32, row: f64) -> Option<Vec<f64>> {
        let p = self.pyramid;
        let b = self.border;
        let nx = if p { 2. * self.height - 1. } else { self.width };
        let ny = self.height;
        let nx0 = nx + 2. * b;
        let ny0 = ny + 2. * b;
        let w = if p { nx } else { nx0 };
        let h = if p { ny } else { ny0 };
        if [nx, ny, b, row].iter().any(|v| *v < 0. || v.fract() != 0.)
            || row > h
            || (row == h && matches!(kind, 30 | 32))
        {
            return None;
        }
        let cells = if p { h * h } else { w * h };
        let vertices = if p {
            (h + 1.) * (h + 2.) / 2.
        } else {
            (w + 1.) * (h + 1.)
        };
        let edges = if p {
            h * (h + 1.)
        } else {
            (w + (w / 2.).ceil()) * h
        };
        // A point list is one JS array. Its temporary row must also fit
        // the same 16 MiB limit as the other variable-length ABI calls.
        if cells + vertices + edges > u32::MAX as f64 || (w + 1.) * 11. * 8. > 16. * 1024. * 1024. {
            return None;
        }
        if kind == 29 {
            return Some(vec![nx, ny, nx0, ny0, h, cells, vertices, edges]);
        }

        let half = self.side / 2.;
        let alt = self.altitude;
        let mut out = Vec::new();
        if kind == 31 {
            let n = if p { row + 1. } else { w + 1. };
            out.reserve(n as usize * 4);
            for i in 0..n as usize {
                let col = i as f64;
                let inside = p || (col >= b && col <= w - b && row >= b && row <= h - b);
                let x = if p {
                    b * half + (h - row) * half + col * self.side
                } else {
                    col * half
                };
                let y = if p { b * alt + row * alt } else { row * alt };
                let degree = if p && (row == 0. || row == h) { 2. } else { 6. };
                out.extend([x, y, f64::from(inside), degree]);
            }
            return Some(out);
        }
        let n = if p { 2. * row + 1. } else { w };
        let extended = Self {
            width: w,
            height: h,
            ..self
        };
        let vertex_start = |r: f64| cells + if p { r * (r + 1.) / 2. } else { r * (w + 1.) };
        out.reserve(n as usize * if kind == 30 { 11 } else { 8 });
        for i in 0..n as usize {
            let col = i as f64;
            let rising = up(p, [col, row]);
            let [x, y] = extended.center([col, row]);
            let inside = p || (col >= b && col < w - b && row >= b && row < h - b);
            if kind == 32 {
                // The packed pyramid stores both marks on upward cells.
                // Rectangular rows store a sloping mark on even columns and
                // a base mark for every column.
                let dy = if rising { alt } else { -alt };
                if i % 2 == 0 {
                    out.extend([x - half / 2., y - dy / 6., f64::from(inside), 2.]);
                }
                if !p || rising {
                    out.extend([x, y + dy / 3., f64::from(inside), 3.]);
                }
                continue;
            }
            let offset = if p { 0. } else { b };
            let index = if inside {
                [row - offset, col - offset]
            } else {
                [-1., -1.]
            };
            let mut adj = [-1.; 3];
            for (slot, [c, r]) in adj.iter_mut().zip(extended.neighbors([col, row])) {
                *slot = if p { r * r + c } else { r * w + c };
            }
            // Surround order is tip, left base, right base in both grids.
            let tip = vertex_start(row + f64::from(!rising)) + ((col + 1.) / 2.).floor();
            let left = vertex_start(row + f64::from(rising)) + (col / 2.).floor();
            out.extend([
                x,
                y,
                f64::from(!rising),
                index[0],
                index[1],
                adj[0],
                adj[1],
                adj[2],
                tip,
                left,
                left + 1.,
            ]);
        }
        Some(out)
    }
}

#[cfg(test)]
mod tests {
    use super::query;

    const RECT: [f64; 8] = [0., 4., 3., 1., 0., 0., 0., 0.];
    const PYRAMID: [f64; 8] = [1., 0., 4., 2., 0., 0., 0., 0.];

    #[test]
    fn diagonal_tie_goes_right_at_all_scales() {
        for side in [1e-9, 0.001, 1., 25., 1e8] {
            let y = side * 3_f64.sqrt() / 4.;
            for strip in -2..4 {
                let x = (strip as f64 + 0.5) * side / 2.;
                for (dx, want) in [
                    (-1e-8, strip - 1),
                    (-1e-12, strip),
                    (0., strip),
                    (1e-8, strip),
                ] {
                    let point = [x + side * dx, y];
                    assert_eq!(query(20, point, side, RECT).unwrap(), [want as f64]);
                    assert_eq!(query(21, point, side, RECT).unwrap()[0], want as f64);
                }
            }
        }
    }

    #[test]
    fn centers_round_trip_including_odd_rows_and_pyramid_margins() {
        for side in [1e-9, 0.5, 3., 40., 1e7] {
            for (f, pyramid) in [(RECT, false), (PYRAMID, true)] {
                for r in 0..4 {
                    for c in 0..if pyramid { 2 * r + 1 } else { 7 } {
                        let at = [c as f64, r as f64];
                        let xy = query(22, at, side, f).unwrap();
                        let up = f64::from((if pyramid { c } else { c + r }) % 2 == 0);
                        assert_eq!(
                            query(21, [xy[0], xy[1]], side, f).unwrap(),
                            [at[0], at[1], up]
                        );
                        assert_eq!(query(26, at, side, f).unwrap(), [up]);
                    }
                }
            }
        }
        assert_eq!(query(21, [0., 0.], 40., PYRAMID), None);
        assert_eq!(query(21, [0., 100.], 40., PYRAMID), None);
        assert_eq!(query(21, [0., 400.], 40., PYRAMID), None);
    }

    #[test]
    fn indexed_pyramid_uses_squares_and_validates_limits() {
        for row in [0, 1, 2, 3, 4, 13, 80, 64_000_000] {
            let mut fields = PYRAMID;
            fields[2] = row as f64 + 1.;
            for col in [0, row, 2 * row] {
                let p = [col as f64, row as f64];
                let info = query(27, p, 1., fields).unwrap();
                assert_eq!(info, [2. * p[1] + 1., p[1] * p[1] + p[0]]);
                assert_eq!(query(28, [info[1], 0.], 1., fields).unwrap(), p);
            }
        }
        assert_eq!(query(28, [-1., 0.], 1., PYRAMID), None);
        assert_eq!(query(28, [16., 0.], 1., PYRAMID), None);
    }

    #[test]
    fn packed_and_rectangular_rows_preserve_point_order() {
        assert_eq!(
            query(29, [0., 0.], 1., PYRAMID).unwrap(),
            [7., 4., 11., 8., 4., 16., 15., 20.]
        );
        assert_eq!(
            query(29, [0., 0.], 1., RECT).unwrap(),
            [4., 3., 6., 5., 5., 30., 42., 45.]
        );
        let apex = query(30, [0., 0.], 10., PYRAMID).unwrap();
        assert_eq!(apex[0], 30.);
        assert_eq!(apex[2..], [0., 0., 0., 2., -1., -1., 16., 17., 18.]);
        let row = query(30, [0., 1.], 10., PYRAMID).unwrap();
        assert_eq!(row[13..22], [1., 1., 1., 1., 3., 0., 20., 17., 18.]);
        let rect = query(30, [0., 1.], 10., RECT).unwrap();
        assert_eq!(rect[13..22], [0., 0., 0., 6., 8., 13., 38., 44., 45.]);
        assert_eq!(rect[3..5], [-1., -1.]);
        assert_eq!(query(31, [0., 4.], 10., PYRAMID).unwrap().len(), 20);
        assert_eq!(query(32, [0., 2.], 10., PYRAMID).unwrap().len(), 24);
        assert_eq!(query(32, [0., 2.], 10., RECT).unwrap().len(), 36);
    }

    #[test]
    fn invalid_scales_coordinates_and_large_rows_do_not_allocate_records() {
        for side in [0., -1., f64::NAN, f64::INFINITY] {
            assert_eq!(query(20, [0., 0.], side, RECT), None);
        }
        for n in [-1., 1.1, 1e20, f64::INFINITY] {
            let mut fields = RECT;
            fields[1] = n;
            assert_eq!(query(30, [0., 0.], 2., fields), None);
        }
        assert_eq!(query(30, [0., 4.], 2., PYRAMID), None);
        assert_eq!(query(32, [0., 5.], 2., RECT), None);
        assert_eq!(query(31, [0., 6.], 2., RECT), None);
        assert_eq!(
            query(23, [0., 0.], f64::MAX, [0., 0., 0., 0., 2., 0., 0., 0.]),
            None
        );
    }
}
