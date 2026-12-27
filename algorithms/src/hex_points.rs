//! Public pointy-top hex helpers. The compatibility point list counts
//! columns from the left of each row, including its margin. Unlike the
//! editor hit test, pixelToHex selects a rectangular strip.
type Pair = [f64; 2];

struct Hex {
    radius: f64,
    width: f64,
    step: f64,
}

impl Hex {
    fn new(radius: f64) -> Option<Self> {
        if !radius.is_finite() || radius <= 0. {
            return None;
        }
        Some(Self {
            radius,
            width: radius * 3_f64.sqrt(),
            step: 2. * radius * 0.75,
        })
    }
    fn offset(&self, row: f64) -> f64 {
        if row % 2. == 1. { self.width / 2. } else { 0. }
    }
    fn center(&self, [col, row]: Pair) -> Pair {
        [
            col * self.width + self.offset(row) + self.width / 2.,
            row * self.step + self.radius,
        ]
    }
    fn locate(&self, [x, y]: Pair) -> Pair {
        let row = (y / self.step).floor();
        [((x - self.offset(row)) / self.width).floor(), row]
    }
    fn vertices(&self, [x, y]: Pair) -> Vec<f64> {
        // Unit vectors at i * pi/3 - pi/2, rounded once as in the legacy
        // point API. Keep the same subpixel offsets on native and wasm.
        const VERTICES: [Pair; 6] = [
            [6.123233995736766e-17, -1.],
            [0.8660254037844386, -0.5],
            [0.8660254037844387, 0.49999999999999983],
            [6.123233995736766e-17, 1.],
            [-0.8660254037844385, 0.5000000000000003],
            [-0.866025403784439, -0.4999999999999994],
        ];
        VERTICES
            .into_iter()
            .flat_map(|[dx, dy]| [x + dx * self.radius, y + dy * self.radius])
            .collect()
    }
    fn edges(&self, [x, y]: Pair) -> [f64; 6] {
        // The compatibility edge block stores just the three upper
        // directions, at pi/6, pi/2 and 5pi/6 from the horizontal.
        let d = self.width / 2.;
        let dx = 0.8660254037844387 * d;
        let upper = y - 0.49999999999999994 * d;
        [
            x + dx,
            upper,
            x + 6.123233995736766e-17 * d,
            y - d,
            x - dx,
            upper,
        ]
    }
}

fn neighbors([col, row]: Pair) -> [Pair; 6] {
    let left = if row % 2. == 1. { col } else { col - 1. };
    [
        [left, row - 1.],
        [left + 1., row - 1.],
        [col - 1., row],
        [col + 1., row],
        [left, row + 1.],
        [left + 1., row + 1.],
    ]
}

fn cube([col, row]: Pair) -> [f64; 3] {
    let x = col - (row / 2.).floor();
    [x, -x - row, row]
}

const CELL: usize = 22;
const CORNER: usize = 4;

struct Layout {
    width: usize,
    height: usize,
    border: usize,
    cells: usize,
    edge_start: usize,
    end: usize,
}

impl Layout {
    fn new(cols: f64, rows: f64, border: f64) -> Option<Self> {
        if [cols, rows, border]
            .iter()
            .any(|n| n.fract() != 0. || *n < 0.)
        {
            return None;
        }
        let w = cols + 2. * border;
        let h = rows + 2. * border;
        let cells = w * h;
        let corners = if cells == 0. {
            0.
        } else {
            2. * (cells + w + h)
        };
        let end = 4. * cells + corners;
        if end > u32::MAX as f64
            || h > u32::MAX as f64
            || (CELL as f64 * w + CORNER as f64 * (4. * w + 2.)) * 8. > 16. * 1024. * 1024.
        {
            return None;
        }
        // Preserve Penpa's fixed edge slots. Beyond the rectangular
        // block, the last w - 1 corners follow the three edges per cell.
        let edge_start = if cells == 0. {
            0.
        } else {
            cells + (w + 1.) * (2. * h + 1.)
        };
        Some(Self {
            width: w as usize,
            height: h as usize,
            border: border as usize,
            cells: cells as usize,
            edge_start: edge_start as usize,
            end: end as usize,
        })
    }

    fn inside(&self, [c, r]: Pair) -> bool {
        c >= self.border as f64
            && r >= self.border as f64
            && c < (self.width - self.border) as f64
            && r < (self.height - self.border) as f64
    }

    // In half-widths, each rim has 2*w + 1 consecutive x positions.
    // The first row creates two rims. Every later row adds one new
    // corner to the preceding rim and one complete new lower rim.
    fn row(&self, hex: &Hex, target: f64) -> Option<Vec<f64>> {
        if target.fract() != 0. || target < 0. || target >= self.height as f64 || self.cells == 0 {
            return None;
        }
        let row = target as usize;
        let w = self.width;
        let new_corners = if row == 0 { 4 * w + 2 } else { 2 * w + 2 };
        let mut out = Vec::with_capacity(CELL * w + CORNER * new_corners);
        out.resize(CELL * w, 0.);
        let mut upper = vec![None; 2 * w + 2];
        let mut lower = vec![None; 2 * w + 2];
        let start = row.saturating_sub(1);
        // Recreate the previous rim locally. Earlier corners only need
        // to be marked occupied and are never returned to the caller.
        let mut next = self.cells;
        if start != 0 {
            let first = (start - 1) % 2;
            upper[first..first + 2 * w + 1].fill(Some(0));
            next += 4 * w + 2 + (start - 1) * (2 * w + 2);
        }
        for r in start..=row {
            for c in 0..w {
                let pos = [c as f64, r as f64];
                let around = neighbors(pos);
                let inside = self.inside(pos);
                let k = c * CELL;
                if r == row {
                    let center = hex.center(pos);
                    out[k..k + 2].copy_from_slice(&center);
                    let index = if inside {
                        [(r - self.border) as f64, (c - self.border) as f64]
                    } else {
                        [-1., -1.]
                    };
                    out[k + 2..k + 4].copy_from_slice(&index);
                    for (i, [x, y]) in around.iter().copied().enumerate() {
                        out[k + 4 + i] =
                            if x >= 0. && x < w as f64 && y >= 0. && y < self.height as f64 {
                                y * w as f64 + x
                            } else {
                                -1.
                            };
                    }
                    out[k + 16..k + CELL].copy_from_slice(&hex.edges(center));
                }

                // Clockwise from the top. Each corner is incident to
                // this cell and the two neighbors across its sides.
                let x = 2 * c + 1 + r % 2;
                let corners = [
                    (x, 0, 0, 1),
                    (x + 1, 1, 1, 3),
                    (x + 1, 3, 3, 5),
                    (x, 4, 5, 4),
                    (x - 1, 3, 4, 2),
                    (x - 1, 1, 2, 0),
                ];
                for (j, (vx, dy, a, b)) in corners.into_iter().enumerate() {
                    let rim = if dy < 2 { &mut upper } else { &mut lower };
                    let slot = *rim[vx].get_or_insert_with(|| {
                        let slot = if next < self.edge_start {
                            next
                        } else {
                            next + 3 * self.cells
                        };
                        next += 1;
                        if r == row {
                            let used = inside || self.inside(around[a]) || self.inside(around[b]);
                            out.extend([
                                slot as f64,
                                vx as f64 * hex.width / 2.,
                                (3 * r + dy) as f64 * hex.radius / 2.,
                                u8::from(used) as f64,
                            ]);
                        }
                        slot
                    });
                    if r == row {
                        out[k + 10 + j] = slot as f64;
                    }
                }
            }
            std::mem::swap(&mut upper, &mut lower);
            lower.fill(None);
        }
        (out.len() == CELL * w + CORNER * new_corners).then_some(out)
    }
}

pub(crate) fn query(kind: u32, at: Pair, radius: f64, fields: [f64; 8]) -> Option<Vec<f64>> {
    let [cols, rows, border, q2, r2, a, b, c] = fields;
    if !fields.iter().all(|x| x.is_finite()) || [a, b, c] != [0.; 3] {
        return None;
    }
    let hex = Hex::new(radius)?;
    let out = match kind {
        33 => hex.locate(at).to_vec(),
        34 => hex.center(at).to_vec(),
        35 => hex.vertices(at),
        36 => neighbors(at)
            .into_iter()
            .filter(|&[q, r]| q >= 0. && q < cols && r >= 0. && r < rows)
            .flatten()
            .collect(),
        37 => vec![
            cube(at)
                .into_iter()
                .zip(cube([q2, r2]))
                .map(|(x, y)| (x - y).abs())
                .fold(0., f64::max),
        ],
        38 | 39 => {
            let g = Layout::new(cols, rows, border)?;
            if kind == 38 {
                vec![
                    g.width as f64,
                    g.height as f64,
                    g.cells as f64,
                    g.edge_start as f64,
                    g.end as f64,
                ]
            } else {
                g.row(&hex, at[1])?
            }
        }
        _ => return None,
    };
    out.iter().all(|x| x.is_finite()).then_some(out)
}

#[cfg(test)]
mod tests {
    use super::*;
    const GRID: [f64; 8] = [4., 3., 0., 0., 0., 0., 0., 0.];

    #[test]
    fn strip_coordinates_keep_offsets_and_boundary_ties() {
        let hex = Hex::new(3.5).unwrap();
        for row in -2..7 {
            for col in -3..8 {
                let at = [col as f64, row as f64];
                assert_eq!(hex.locate(hex.center(at)), at);
            }
        }
        assert_eq!(hex.locate([hex.width / 2., hex.step]), [0., 1.]);
        assert_eq!(hex.locate([hex.width / 2. - 0.0001, hex.step]), [-1., 1.]);
        assert_eq!(
            query(36, [1., 1.], 1., GRID).unwrap(),
            [1., 0., 2., 0., 0., 1., 2., 1., 1., 2., 2., 2.]
        );
        assert_eq!(query(37, [3., 3.], 1., GRID).unwrap(), [5.]);
    }

    #[test]
    fn corners_use_the_same_two_slots_along_each_shared_edge() {
        let hex = Hex::new(3.25).unwrap();
        for w in 1..=9 {
            for h in 1..=7 {
                for border in 0..=2 {
                    let g = Layout::new(w as f64, h as f64, border as f64).unwrap();
                    let mut slots = std::collections::BTreeMap::new();
                    let mut seen = std::collections::BTreeSet::new();
                    let mut rings = Vec::new();
                    for row in 0..g.height {
                        let data = g.row(&hex, row as f64).unwrap();
                        let (cells, corners) = data.split_at(g.width * CELL);
                        for v in corners.as_chunks::<CORNER>().0 {
                            let slot = v[0] as usize;
                            assert!(
                                slot >= g.cells
                                    && slot < g.end
                                    && (slot < g.edge_start || slot >= g.edge_start + 3 * g.cells)
                            );
                            assert!(slots.insert(slot, v[3] == 1.).is_none());
                        }
                        for c in cells.as_chunks::<CELL>().0 {
                            let ring = c[10..16].iter().map(|x| *x as usize).collect::<Vec<_>>();
                            for &s in &ring {
                                assert!(slots.contains_key(&s));
                            }
                            if c[2] != -1. {
                                seen.extend(ring.iter().copied());
                            }
                            rings.push((ring, c[4..10].to_vec()));
                        }
                    }
                    assert_eq!(slots.len() + 4 * g.cells, g.end);
                    for (s, used) in slots {
                        assert_eq!(used, seen.contains(&s));
                    }
                    for (ring, adjacent) in &rings {
                        for &a in adjacent.iter().filter(|&&a| a != -1.) {
                            let other = &rings[a as usize].0;
                            assert_eq!(ring.iter().filter(|s| other.contains(s)).count(), 2);
                        }
                    }
                }
            }
        }
    }

    #[test]
    fn legacy_vertex_overflow_follows_the_edge_block() {
        let g = Layout::new(3., 1., 0.).unwrap();
        let data = g.row(&Hex::new(1.).unwrap(), 0.).unwrap();
        assert_eq!(g.edge_start, 15);
        assert_eq!(g.end, 26);
        assert_eq!(&data[10..16], &[3., 4., 5., 6., 7., 8.]);
        assert_eq!(
            &data[2 * CELL + 10..2 * CELL + 16],
            &[13., 14., 24., 25., 11., 10.]
        );
    }

    #[test]
    fn bounds_refuse_invalid_scales_and_oversized_rows() {
        for side in [0., -1., f64::INFINITY, f64::NAN] {
            assert_eq!(query(33, [0., 0.], side, GRID), None);
        }
        assert!(Layout::new(0., 10., 0.).is_some());
        assert!(Layout::new(-1., 3., 2.).is_none());
        assert!(Layout::new(4., 1.3, 2.).is_none());
        assert!(Layout::new(100000., 2., 0.).is_none());
        assert!(Layout::new(20000., 200000., 2.).is_none());
        assert_eq!(query(39, [0., 3.], 1., GRID), None);
        assert_eq!(query(39, [0., 1.5], 1., GRID), None);
        assert_eq!(query(35, [f64::MAX, 0.], f64::MAX, GRID), None);
    }
}
