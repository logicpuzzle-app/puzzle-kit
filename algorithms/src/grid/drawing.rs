//! Geometry for the original editor. The public packed point arrays
//! have different margins, vertex order and pyramid conventions.
use super::{Rect, Shape, integer};

// Preserve the previous SVG coordinates down to the last bit. These
// are (cos(a), sin(a)) for a = PI/6 + (PI/3)*i, i=0..5, in drawing
// order. Keeping the unit ring also avoids six trig calls per cell.
const RING: [[f64; 2]; 6] = [
    [0.8660254037844387, 0.49999999999999994],
    [6.123233995736766e-17, 1.],
    [-0.8660254037844385, 0.5000000000000003],
    [-0.8660254037844388, -0.4999999999999997],
    [-1.8369701987210297e-16, -1.],
    [0.8660254037844384, -0.5000000000000004],
];

/// A square lattice is separable. One row and one column of numbers
/// describe every intersection, edge midpoint, cell center and corner.
/// Return the output extent first, then [near, center, far] for each
/// signed slot. A corner uses near + size, which need not round exactly
/// like the next vertex's pad + (index + 1) * size.
pub(super) fn square_axis(
    [start, logical]: [f64; 2],
    count: f64,
    [
        cells,
        size,
        pad,
        before,
        after,
        extra_before,
        extra_after,
        reserved,
    ]: [f64; 8],
) -> Option<Vec<f64>> {
    if !integer(start)
        || !matches!(logical, 0. | 1.)
        || !integer(count)
        || !(0. ..=256.).contains(&count)
        || ![cells, before, after]
            .into_iter()
            .all(|n| integer(n) && n >= 0.)
        || ![size, pad, extra_before, extra_after]
            .into_iter()
            .all(f64::is_finite)
        || size <= 0.
        || reserved != 0.
    {
        return None;
    }
    let length = cells + before + after;
    if !integer(length) {
        return None;
    }
    let origin = if logical == 1. { before } else { 0. };
    let mut result = Vec::with_capacity(1 + 3 * count as usize);
    result.push(length * size + pad * 2. + extra_before + extra_after);
    for i in 0..count as usize {
        let slot = start + i as f64;
        if !integer(slot) || !integer(slot + origin) {
            return None;
        }
        let edge = pad + (slot + origin) * size;
        result.extend([edge, edge + size / 2., edge + size]);
    }
    result.iter().all(|x| x.is_finite()).then_some(result)
}

fn up(row: f64, col: f64, phase: u32) -> bool {
    (row + phase as f64 + col) % 2. == 0.
}

impl Shape {
    // In each row x is monotone and both triangle orientations
    // reach the full height. Hexagons alternate between two offsets.
    // The last pyramid row contains both horizontal extrema.
    fn outline(self, g: Rect) -> Option<Vec<f64>> {
        let mut min_x = f64::INFINITY;
        let mut min_y = f64::INFINITY;
        let mut max_x = f64::NEG_INFINITY;
        let mut max_y = f64::NEG_INFINITY;
        let mut cell = Vec::with_capacity(14);
        for row in [0., 1., g.rows - 1.] {
            if row >= g.rows {
                continue;
            }
            let last = if matches!(self, Self::Pyramid) {
                row
            } else {
                g.cols - 1.
            };
            for col in [0., last] {
                cell.clear();
                self.append(&mut cell, g, row, col);
                for &[x, y] in cell[2..].as_chunks::<2>().0 {
                    min_x = min_x.min(x);
                    min_y = min_y.min(y);
                    max_x = max_x.max(x);
                    max_y = max_y.max(y);
                }
            }
        }
        let frame = if matches!(self, Self::Pyramid) {
            vec![
                (min_x + max_x) / 2.,
                min_y - 4.,
                max_x + 4.,
                max_y + 4.,
                min_x - 4.,
                max_y + 4.,
            ]
        } else {
            vec![
                min_x - 2.,
                min_y - 2.,
                max_x - min_x + 4.,
                max_y - min_y + 4.,
            ]
        };
        frame.iter().all(|v| v.is_finite()).then_some(frame)
    }

    // A row slice starts at a logical column. Signed positions are
    // allowed for margin drawing and do not authorize any board access.
    fn append(self, out: &mut Vec<f64>, g: Rect, row: f64, col: f64) {
        let (dx, dy) = self.spacing();
        let s = g.size;
        match self {
            Self::Hex(phase) => {
                let r = row + g.top;
                let w = s * dx;
                let shift = if (r + phase as f64) % 2. == 1. {
                    w / 2.
                } else {
                    0.
                };
                let x = g.pad + (col + g.left) * w + shift + w / 2.;
                let y = g.pad + r * (s * dy) + s / 2.;
                out.extend([x, y]);
                for [a, b] in RING {
                    out.extend([x + s / 2. * a, y + s / 2. * b]);
                }
            }
            Self::Triangle(phase) => {
                let (r, c) = (row + g.top, col + g.left);
                let h = s * dy;
                let (x, y) = (g.pad + c * (s * dx), g.pad + r * h);
                let mid = x + s / 2.;
                if up(r, c, phase) {
                    out.extend([mid, y + h / 2. + h / 6., mid, y, x + s, y + h, x, y + h]);
                } else {
                    out.extend([mid, y + h / 2. - h / 6., x, y, x + s, y, mid, y + h]);
                }
            }
            Self::Pyramid => {
                // This legacy layout centres the mark at half height
                // and ignores the rectangular grid margins.
                let h = s * dy;
                let offset = (g.rows * s - (row + 1.) * s) / 2.;
                let (x, y) = (g.pad + offset + col * s, g.pad + row * h);
                let mid = x + s / 2.;
                out.extend([mid, y + h / 2., x, y, x + s, y, mid, y + h]);
            }
        }
    }
}

pub(super) fn query(
    kind: u32,
    [col, row]: [f64; 2],
    arg: f64,
    fields: [f64; 8],
) -> Option<Vec<f64>> {
    if !integer(row) || !integer(col) {
        return None;
    }
    if kind == 46 || kind == 47 {
        if fields != [0.; 8] {
            return None;
        }
        if kind == 46 {
            if !arg.is_finite() || arg <= 0. {
                return None;
            }
            let altitude = Shape::Triangle(0).spacing().1 * arg;
            return Some(vec![altitude, arg, if up(row, col, 0) { 1. } else { 0. }]);
        }
        let count = row * (row + 1.) / 2.;
        return (arg == 0. && col == 0. && row >= 0. && count < (1u64 << 53) as f64)
            .then(|| vec![row + 1., count]);
    }
    let frame = (48..=52).contains(&kind);
    let kind = if frame { kind - 7 } else { kind };
    let shape = match kind {
        41 | 42 => Shape::Hex(kind - 41),
        43 | 44 => Shape::Triangle(kind - 43),
        45 => Shape::Pyramid,
        _ => return None,
    };
    let g = Rect::new(fields)?;
    if frame {
        if [col, row, arg] != [0.; 3] {
            return None;
        }
        return shape.outline(g);
    }
    if !integer(arg) || !(1. ..=64.).contains(&arg) || !integer(col + arg - 1.) {
        return None;
    }
    let width = if matches!(shape, Shape::Hex(_)) {
        14
    } else {
        8
    };
    let mut out = Vec::with_capacity(width * arg as usize);
    for i in 0..arg as usize {
        shape.append(&mut out, g, row, col + i as f64);
    }
    out.iter().all(|v| v.is_finite()).then_some(out)
}
