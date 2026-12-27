//! Direct picks on an unedited lattice. Logical cell coordinates
//! exclude the margins. Each shape has its own spacing and row offsets.
//! No entity IDs or annotation keys cross this boundary.

mod drawing;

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

fn read_fields(data: &[u8]) -> Option<[f64; 8]> {
    let mut fields = [0.; 8];
    if data.len() != fields.len() * 8 {
        return None;
    }
    for (dst, bytes) in fields.iter_mut().zip(data.as_chunks::<8>().0) {
        *dst = f64::from_le_bytes(*bytes);
    }
    Some(fields)
}

impl Rect {
    fn new(fields: [f64; 8]) -> Option<Self> {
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

#[derive(Clone, Copy)]
enum Shape {
    Hex(u32),
    Triangle(u32),
    Pyramid,
}

impl Shape {
    // Work in units of cellSize. The triangle step is the horizontal
    // distance between successive triangle centres (half a side).
    fn spacing(self) -> (f64, f64) {
        let altitude = 3_f64.sqrt() / 2.;
        match self {
            Self::Hex(_) => (altitude, 0.75),
            Self::Triangle(_) => (0.5, altitude),
            Self::Pyramid => (1., altitude),
        }
    }

    fn frame(self, g: Rect, px: f64, py: f64) -> Option<Vec<f64>> {
        let (dx, dy) = self.spacing();
        let (h, w) = g.extent();
        let (step, pitch) = (dx * g.size, dy * g.size);
        let (width, height) = match self {
            Self::Hex(_) => (w * step + step / 2., (h - 1.) * pitch + g.size),
            Self::Triangle(_) => ((w + 1.) * step, h * pitch),
            Self::Pyramid => (g.rows * step, g.rows * pitch),
        };
        // Supply the same rounded dimensions both to the SVG and to its
        // boundary test. Reassociating (pad + width) can lose an edge.
        let (width, height) = (width + 2. * g.pad, height + 2. * g.pad);
        if !width.is_finite() || !height.is_finite() {
            return None;
        }
        let inside = px >= g.pad && py >= g.pad && px <= width - g.pad && py <= height - g.pad;
        Some(vec![width, height, if inside { 1. } else { 0. }])
    }

    fn pick(self, g: Rect, x: f64, y: f64) -> Option<Vec<f64>> {
        let (dx, dy) = self.spacing();
        // The pyramid is centred on the widest row. Its layout has no margins.
        let (top, left) = match self {
            Self::Pyramid => (0., 0.),
            _ => (g.top, g.left),
        };
        // A hit is at most half a unit from the centre. Row pitch is at
        // least 0.75 and column pitch at least 0.5. For each row, examine
        // only the nearest column and its neighbours, even for a pyramid.
        let base = (y / dy).floor() - top;
        let mut best = f64::INFINITY;
        let mut target = None;
        // Round-off at an oblique bisector must not pick a cell by iteration order.
        let eps = 8. * f64::EPSILON * (1. + x.abs() + y.abs());
        for row in [base - 1., base, base + 1.] {
            if !(0. ..g.rows).contains(&row) {
                continue;
            }
            let r = row + top;
            let (origin, cols) = match self {
                Self::Hex(phase) => (
                    (left + 0.5 + 0.5 * (((r as u32 + phase) & 1) as f64)) * dx,
                    g.cols,
                ),
                Self::Triangle(_) => ((left + 1.) * dx, g.cols),
                Self::Pyramid => ((g.rows - row) / 2., row + 1.),
            };
            let c = rounded((x - origin) / dx);
            for col in [c - 1., c, c + 1.] {
                if !(0. ..cols).contains(&col) {
                    continue;
                }
                let offset = match self {
                    Self::Hex(_) => 0.5,
                    Self::Triangle(phase) => {
                        let up = (r as u32 ^ (col + left) as u32 ^ phase) & 1 == 0;
                        if up { 2. * dy / 3. } else { dy / 3. }
                    }
                    Self::Pyramid => dy / 2.,
                };
                let a = x - (origin + col * dx);
                let b = y - (r * dy + offset);
                let d = a * a + b * b;
                if d + eps < best {
                    best = d;
                    target = Some([row, col]);
                } else if (d - best).abs() <= eps {
                    best = best.min(d);
                    target = None;
                }
            }
        }
        let selected = target?;
        (best <= 0.25 + eps).then(|| Vec::from(selected))
    }
}

/// Within a point kind the hit tests already require uniqueness. Across
/// kinds, a tie is resolved by a tool's explicit candidate order.
fn ordered_target(at: [f64; 2], radius: f64, fields: [f64; 8]) -> Option<Vec<f64>> {
    let [count, policy, ..] = fields;
    if !(1.0..=3.0).contains(&count)
        || count.fract() != 0.0
        || fields.iter().any(|x| !x.is_finite())
    {
        return None;
    }
    let limit = match policy {
        0. | 1. => radius,   // inclusive or exclusive pixel radius
        2. => radius * 0.7,  // cell only or vertex only
        3. => radius * 0.55, // half line
        4. => radius * 0.4,  // ordinary line
        _ => return None,
    };
    if policy >= 2. && (!radius.is_finite() || radius <= 0.) {
        return None;
    }
    let mut best = None;
    let mut distance = f64::INFINITY;
    for (slot, xy) in fields[2..]
        .as_chunks::<2>()
        .0
        .iter()
        .take(count as usize)
        .enumerate()
    {
        let x = at[0] - xy[0];
        let y = at[1] - xy[1];
        let d = (x * x + y * y).sqrt();
        if !d.is_finite() {
            return None;
        }
        if d < distance && (d < limit || policy == 0. && d == limit) {
            distance = d;
            best = Some(slot);
        }
    }
    Some(vec![best? as f64, distance])
}

/// Regular lattice ABI. For neighbours x and y are logical column and
/// row. Pointer operations take SVG coordinates. No hit or malformed input
/// returns None. A result never outlives the current request.
pub fn grid_sample(kind: u32, at: [f64; 2], radius: f64, data: &[u8]) -> Option<Vec<f64>> {
    let fields = read_fields(data)?;
    let [px, py] = at;
    if !px.is_finite() || !py.is_finite() || radius.is_nan() || radius < 0. {
        return None;
    }
    if kind == 19 {
        return ordered_target(at, radius, fields);
    }
    if (20..=32).contains(&kind) {
        return crate::triangles::query(kind, at, radius, fields);
    }
    if (33..=39).contains(&kind) {
        return crate::hex_points::query(kind, at, radius, fields);
    }
    if kind == 40 {
        return crate::cairo::faces(radius, fields);
    }
    if (41..=52).contains(&kind) {
        return drawing::query(kind, at, radius, fields);
    }
    if (54..=57).contains(&kind) {
        return crate::snub::faces(kind, radius, fields);
    }
    if kind == 58 || kind == 59 {
        return drawing::stacked(kind, at, radius, fields);
    }
    if kind == 53 {
        return drawing::square_axis(at, radius, fields);
    }
    let g = Rect::new(fields)?;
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
    match kind {
        16 => return Shape::Hex(0).frame(g, px, py),
        17 => return Shape::Triangle(0).frame(g, px, py),
        18 => return Shape::Pyramid.frame(g, px, py),
        _ => {}
    }
    let (x, y) = ((px - g.pad) / g.size, (py - g.pad) / g.size);
    if !integer(x.floor()) || !integer(y.floor()) {
        return None;
    }
    match kind {
        11 | 12 => Shape::Hex(kind - 11).pick(g, x, y),
        13 | 14 => Shape::Triangle(kind - 13).pick(g, x, y),
        15 => Shape::Pyramid.pick(g, x, y),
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
    fn square_axes_preserve_separate_origins_and_export_padding() {
        let fields = pack(&[3., 10., 5., 1., 2., 0.5, 2.5, 0.]);
        let axis = |x, logical, n| grid_sample(53, [x, logical], n, &fields);
        assert_eq!(
            axis(-1., 1., 2.),
            Some(vec![73., 5., 10., 15., 15., 20., 25.])
        );
        assert_eq!(
            axis(-1., 0., 2.),
            Some(vec![73., -5., 0., 5., 5., 10., 15.])
        );
        assert_eq!(axis(1., 1., 0.), Some(vec![73.]));
        assert_eq!(axis(0., 0., 256.).unwrap().len(), 769);
        for (x, logical, count) in [
            (0.5, 0., 1.),
            (1., 2., 1.),
            (0., 0., 1.5),
            (0., 1., 257.),
            (f64::INFINITY, 0., 1.),
        ] {
            assert_eq!(axis(x, logical, count), None);
        }
    }

    #[test]
    fn square_axes_reject_invalid_layouts_and_partial_overflow() {
        for (i, v) in [
            (0, -1.),
            (1, 0.),
            (1, f64::MAX),
            (2, f64::NAN),
            (3, 3.5),
            (4, -1.),
            (5, f64::INFINITY),
            (6, f64::NAN),
            (7, 1.),
        ] {
            let mut fields = [3., 10., 5., 1., 2., 0.5, 2.5, 0.];
            fields[i] = v;
            assert_eq!(grid_sample(53, [0., 0.], 3., &pack(&fields)), None);
        }
        let fields = pack(&[1., f64::MAX / 3., 0., 0., 0., 0., 0., 0.]);
        assert_eq!(grid_sample(53, [0., 0.], 8., &fields), None);
    }

    #[test]
    fn square_axes_keep_both_orders_of_floating_point_addition() {
        let size = 13.3;
        let pad = 0.15;
        let fields = pack(&[14., size, pad, 2., 0., 0., 0., 0.]);
        let row = grid_sample(53, [-2., 1.], 16., &fields).unwrap();
        for (i, coords) in row[1..].as_chunks::<3>().0.iter().enumerate() {
            let start = pad + i as f64 * size;
            assert_eq!(*coords, [start, start + size / 2., start + size]);
        }
    }

    #[test]
    fn ordered_target_compares_all_kinds_and_keeps_first_ties() {
        let pick = |count, policy, r| {
            grid_sample(
                19,
                [0., 0.],
                r,
                &pack(&[count, policy, 3., 4., -3., 4., 0., 1.]),
            )
        };
        assert_eq!(pick(1., 0., 5.), Some(vec![0., 5.]));
        assert_eq!(pick(2., 0., f64::INFINITY), Some(vec![0., 5.]));
        assert_eq!(pick(3., 1., 5.), Some(vec![2., 1.]));
        assert_eq!(pick(2., 1., 5.), None);
        assert_eq!(pick(2., 2., 8.), Some(vec![0., 5.]));
        assert_eq!(pick(2., 3., 8.), None);
        assert_eq!(pick(2., 3., 10.), Some(vec![0., 5.]));
        assert_eq!(pick(2., 4., 10.), None);
        assert_eq!(pick(2., 4., 12.5), None);
        assert_eq!(pick(2., 4., 13.), Some(vec![0., 5.]));
        assert_eq!(pick(2., 4., f64::INFINITY), None);
        assert_eq!(pick(2., 0., -1.), None);
        assert_eq!(pick(2., 0., f64::NAN), None);
    }

    #[test]
    fn ordered_target_rejects_invalid_records_even_after_an_exact_hit() {
        let mut fields = [3., 0., 0., 0., 0., 0., 0., 0.];
        for (slot, bad) in [
            (0, 0.),
            (0, 1.2),
            (0, 4.),
            (1, -1.),
            (1, 2.5),
            (1, 8.),
            (6, f64::INFINITY),
            (7, f64::NAN),
        ] {
            let keep = fields[slot];
            fields[slot] = bad;
            assert!(grid_sample(19, [0., 0.], 1., &pack(&fields)).is_none());
            fields[slot] = keep;
        }
        assert!(grid_sample(19, [0., 0.], 1., &pack(&fields[0..7])).is_none());
        assert_eq!(
            grid_sample(19, [0., 0.], 0., &pack(&fields)),
            Some(vec![0., 0.])
        );
        fields[1] = 1.;
        assert!(grid_sample(19, [0., 0.], 0., &pack(&fields)).is_none());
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
    fn staggered_rows_obey_phase_and_margins() {
        let a = 3_f64.sqrt() / 2.;
        let at = |kind, x: f64, y: f64| sample(kind, 5. + 10. * x, 5. + 10. * y, 0.);
        assert_eq!(at(11, 2. * a, 1.25), Some(vec![0., 0.]));
        assert_eq!(at(12, 2. * a, 1.25), None); // midway between two cells
        assert_eq!(at(12, 2. * a + 1e-7, 1.25), Some(vec![0., 1.]));
        assert_eq!(at(13, 1., a * 5. / 3.), Some(vec![0., 0.]));
        assert_eq!(at(14, 1., a * 4. / 3.), Some(vec![0., 0.]));
        assert_eq!(at(13, 1.25, a * 1.5), None);
        assert_eq!(at(13, 0., a * 1.5), None);
    }

    #[test]
    fn pyramid_has_an_inclusive_radius_and_one_more_cell_per_row() {
        let a = 3_f64.sqrt() / 2.;
        let at = |x: f64, y: f64| sample(15, 5. + 10. * x, 5. + 10. * y, 0.);
        assert_eq!(at(1., a / 2.), Some(vec![0., 0.]));
        assert_eq!(at(0., 1.5 * a), Some(vec![1., 0.]));
        assert_eq!(at(1., 1.5 * a), None);
        assert_eq!(at(2., 1.5 * a), Some(vec![1., 1.]));
        assert_eq!(at(2.000001, 1.5 * a), None);
        assert_eq!(at(0., 0.), None);
        let fields = pack(&[100_000., 3., 1., 0., 0., 0., 0., 0.]);
        assert_eq!(
            grid_sample(15, [99999.5, 99999.5 * a], 0., &fields),
            Some(vec![99999., 99999.])
        );
    }

    #[test]
    fn frames_follow_rendered_width_and_height() {
        for (kind, x, y) in [(16, 59., 52.), (17, 40., 56.), (18, 25., 22.)] {
            let size = sample(kind, x, y, 0.).unwrap();
            assert_eq!(size[2], 1.);
            assert_eq!(sample(kind, x + 3., y, 0.).unwrap()[2], 0.);
            assert_eq!(sample(kind, x, y + 3., 0.).unwrap()[2], 0.);
            let corner = sample(kind, size[0] - RECT[3], size[1] - RECT[3], 0.).unwrap();
            assert_eq!(corner, size);
        }
    }

    #[test]
    fn drawn_centers_hit_the_same_logical_cell_after_margin_and_phase_changes() {
        for kind in 41..=45 {
            let stride = if kind < 43 { 14 } else { 8 };
            for row in 0..2 {
                let cols = if kind == 45 { row + 1 } else { 3 };
                let batch = sample(kind, 0., row as f64, cols as f64).unwrap();
                for col in 0..cols {
                    let cell = &batch[col * stride..(col + 1) * stride];
                    assert_eq!(cell, sample(kind, col as f64, row as f64, 1.).unwrap());
                    assert_eq!(
                        sample(kind - 30, cell[0], cell[1], 0.),
                        Some(vec![row as f64, col as f64])
                    );
                }
            }
        }
    }

    #[test]
    fn editor_frames_cover_only_drawn_cells_including_stagger_and_ignoring_pyramid_margins() {
        let g = [1., 1., 10., 5., 1., 2., 3., 1.];
        let frame = |kind| grid_sample(kind, [0., 0.], 0., &pack(&g)).unwrap();
        assert!(frame(48)[0] > frame(49)[0]);
        assert_eq!(frame(48)[1], 10.5);
        assert_eq!(frame(48)[3], 14.);
        assert_eq!(frame(50), frame(51));
        assert_eq!(frame(50)[2], 14.);
        let p = frame(52);
        assert_eq!(p[..3], [10., 1., 19.]);
        assert_eq!(p[4], 1.);
        assert_eq!(p[3], p[5]);
        assert_eq!(sample(52, 0., 0., 0.).unwrap()[0], 15.);
        assert_eq!(sample(52, 1., 0., 0.), None);
        assert_eq!(sample(49, 0., 0., 1.), None);
        let huge = [1e6, 1e6, 40., 20., 0., 0., 0., 0.];
        assert_eq!(
            grid_sample(48, [0., 0.], 0., &pack(&huge)).unwrap()[3],
            30_000_014.
        );
    }

    #[test]
    fn drawing_preserves_vertex_order_and_pyramid_half_height() {
        let root = 3_f64.sqrt();
        let hex = sample(41, -1., -1., 1.).unwrap();
        assert_eq!(&hex[..2], &[5. + 2.5 * root, 10.]);
        assert!(hex[2] > hex[0] && hex[3] > hex[1]);
        assert_eq!(hex[5], 15.);
        assert_eq!(hex[11], 5.);
        let up = sample(43, 0., 0., 1.).unwrap();
        let down = sample(44, 0., 0., 1.).unwrap();
        assert!(up[1] > down[1]);
        assert_eq!(up[2], 15.);
        assert_eq!(down[2], 10.);
        let p = sample(45, 0., 0., 1.).unwrap();
        assert_eq!(&p[2..6], &[10., 5., 20., 5.]);
        assert_eq!(p[0], 15.);
        assert_eq!(p[1], 5. + root * 2.5);
    }

    #[test]
    fn editor_size_direction_and_pyramid_counts_are_explicit() {
        let z = pack(&[0.; 8]);
        for (x, y, up) in [(0., 0., 1.), (1., 0., 0.), (-1., 1., 1.)] {
            assert_eq!(
                grid_sample(46, [x, y], 40., &z),
                Some(vec![3_f64.sqrt() * 20., 40., up])
            );
        }
        assert_eq!(grid_sample(47, [0., 0.], 0., &z), Some(vec![1., 0.]));
        assert_eq!(grid_sample(47, [0., 10.], 0., &z), Some(vec![11., 55.]));
        assert_eq!(grid_sample(47, [0., 1e9], 0., &z), None);
        assert_eq!(grid_sample(46, [0., 1.], 0., &z), None);
        assert_eq!(grid_sample(46, [0., 1.], f64::INFINITY, &z), None);
    }

    #[test]
    fn drawing_queries_reject_overflow_and_unbounded_or_fractional_batches() {
        assert_eq!(sample(41, 0., 0., 64.).unwrap().len(), 14 * 64);
        for n in [0., 1.5, 65., f64::INFINITY] {
            assert_eq!(sample(45, 0., 0., n), None);
        }
        assert_eq!(sample(42, 0.5, 0., 1.), None);
        assert_eq!(sample(42, 0., -0.5, 1.), None);
        assert_eq!(sample(44, i32::MAX as f64, 0., 2.), None);
        assert_eq!(sample(46, 0., 0., 1.), None);
        let big = [1., 1., f64::MAX, 0., 0., 0., 0., 0.];
        assert_eq!(grid_sample(43, [4., 0.], 1., &pack(&big)), None);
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
        assert!(sample(255, 0., 0., 0.).is_none());
    }
}
