//! Cairo pentagonal tiling. One period of the staggered triangular
//! lattice has six anchors and four faces. Construct each shared anchor
//! once, including the east and south fringe. The point and face slots
//! are local to this operation.
type Point = [f64; 2];
type Anchors = [Point; 6];
type Pentagon = [Point; 5];

fn lattice(i: usize, j: usize, size: f64) -> Anchors {
    let i = i as f64;
    let j = j as f64;
    let root = 3_f64.sqrt();
    let a = 1. + 0.5 * root;
    let x = i * a + j * 0.5 + 0.5;
    let y = j * a - i * 0.5 + 0.5;
    [
        [x, y],
        [x + 0.5 + root / 6., y],
        [x, y + 0.5 + root / 6.],
        [x + 0.5, y + 0.5 + root / 3.],
        [x + 0.75 + root / 4., y + 0.25 + root / 4.],
        [x + 0.5 + root / 3., y - 0.5],
    ]
    .map(|[x, y]| [x * size, y * size])
}

// The original importer visited edge midpoints before the two nearby
// corners in each new period. At subpixel scales an earlier midpoint can
// be within the original 0.1 coordinate tolerance. Preserve its exact
// location for old files. Below 0.2 even distinct sides were conflated,
// so use the actual six anchors there.
fn anchors(i: usize, j: usize, size: f64) -> Anchors {
    let mut points = lattice(i, j, size);
    if size > 0.2 && size < 0.35 {
        // Direction cosines for 330 and 60 degrees as evaluated by the
        // original point generator (including rounding).
        let west = lattice(i - 1, j, size)[4];
        let north = lattice(i, j - 1, size)[4];
        for (index, [x, y], [cos, sin]) in [
            (2, west, [0.8660254037844384, -0.5000000000000004]),
            (5, north, [0.5000000000000001, 0.8660254037844386]),
        ] {
            let candidate = [x + 0.5 * size * cos, y + 0.5 * size * sin];
            let dx = points[index][0] - candidate[0];
            let dy = points[index][1] - candidate[1];
            if dx * dx + dy * dy < 0.01 {
                points[index] = candidate;
            }
        }
    }
    points
}

// Clockwise in screen coordinates, with the same starting vertices as
// the legacy angle ordering. Corners on a seam use the adjacent period.
fn period(here: &Anchors, east: &Anchors, south: &Anchors, diagonal: &Anchors) -> [Pentagon; 4] {
    let [a, b, c, d, e, f] = *here;
    [
        [a, b, e, d, c],
        [f, east[0], east[2], e, b],
        [d, e, south[5], south[1], south[0]],
        [e, east[2], east[3], diagonal[0], south[5]],
    ]
}

const RECORD: usize = 12;
const MAX_FACES: usize = (16 * 1024 * 1024) / (RECORD * 8);

/// Kind 40. Return logical row and column followed by five xy pairs.
/// A single request computes the offset and the ordering of the whole
/// board. Omitted cells are filtered by the existing topology builder.
pub(crate) fn faces(size: f64, fields: [f64; 8]) -> Option<Vec<f64>> {
    let [cols, rows, pad, a, b, c, d, e] = fields;
    if !size.is_finite()
        || size <= 0.
        || !pad.is_finite()
        || [a, b, c, d, e] != [0.; 5]
        || [cols, rows]
            .into_iter()
            .any(|n| n.fract() != 0. || n < 0. || n > u32::MAX as f64)
    {
        return None;
    }
    if rows == 0. || cols == 0. {
        return Some(Vec::new());
    }
    if rows * cols * 4. > MAX_FACES as f64 {
        return None;
    }
    let (h, w) = (rows as usize, cols as usize);
    let mut out = Vec::with_capacity(4 * h * w);
    let mut min = [f64::INFINITY; 2];
    let strip = |row| {
        (1..=w + 1)
            .map(|col| anchors(col, row, size))
            .collect::<Vec<_>>()
    };
    let mut current = strip(1);
    for j in 1..=h {
        let next = strip(j + 1);
        for i in 0..w {
            for points in period(&current[i], &current[i + 1], &next[i], &next[i + 1]) {
                let mut center = [0.; 2];
                for p in points {
                    for axis in 0..2 {
                        min[axis] = min[axis].min(p[axis]);
                        center[axis] += p[axis];
                    }
                }
                out.push((center.map(|v| v / 5.), points));
            }
        }
        current = next;
    }
    let offset = min.map(|v| pad - v);
    for (center, points) in &mut out {
        for point in std::iter::once(center).chain(points) {
            for axis in 0..2 {
                point[axis] += offset[axis];
                if !point[axis].is_finite() {
                    return None;
                }
            }
        }
    }
    // Keep the original stable center order after applying padding. Its
    // ranks are the logical row and column used by saved Cairo boards.
    out.sort_by(|(a, _), (b, _)| a[1].total_cmp(&b[1]).then_with(|| a[0].total_cmp(&b[0])));
    let mut records = Vec::with_capacity(out.len() * RECORD);
    for (i, (_, points)) in out.into_iter().enumerate() {
        records.extend([(i / (2 * w)) as f64, (i % (2 * w)) as f64]);
        records.extend(points.into_iter().flatten());
    }
    Some(records)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn fields(w: f64, h: f64, pad: f64) -> [f64; 8] {
        [w, h, pad, 0., 0., 0., 0., 0.]
    }
    #[test]
    fn includes_fringe_and_uses_shared_anchors() {
        for (w, h) in [(1, 1), (2, 3), (5, 1), (1, 6), (6, 7)] {
            let data = faces(12.5, fields(w as f64, h as f64, 3.)).unwrap();
            assert_eq!(data.len(), 4 * w * h * RECORD);
            let mut vertices = std::collections::BTreeSet::new();
            let mut sides = std::collections::BTreeMap::new();
            let mut min = [f64::INFINITY; 2];
            for (i, row) in data.as_chunks::<RECORD>().0.iter().enumerate() {
                assert_eq!(
                    [row[0], row[1]],
                    [(i / (2 * w)) as f64, (i % (2 * w)) as f64]
                );
                let ring = row[2..].as_chunks::<2>().0;
                let mut area = 0.;
                for j in 0..5 {
                    let [x, y] = ring[j];
                    min[0] = min[0].min(x);
                    min[1] = min[1].min(y);
                    let [u, v] = ring[(j + 1) % 5];
                    area += x * v - y * u;
                    let a = [x.to_bits(), y.to_bits()];
                    let b = [u.to_bits(), v.to_bits()];
                    vertices.insert(a);
                    assert_ne!(a, b);
                    *sides.entry((a.min(b), a.max(b))).or_insert(0) += 1;
                }
                assert!(area > 0.);
            }
            assert!(min.iter().all(|n| (n - 3.).abs() < 1e-11));
            assert!(sides.values().all(|&count| count == 1 || count == 2));
            assert_eq!(vertices.len() + 4 * w * h, sides.len() + 1);
            assert_eq!(vertices.len(), 6 * w * h + 3 * (w + h) + 1);
        }
    }

    #[test]
    fn preserves_subpixel_corner_selection() {
        let data = faces(0.25, fields(1., 1., 0.)).unwrap();
        assert_eq!(
            data[2..6],
            [0.2957531754730548, 0., 0.5290063509461096, 0.0625]
        );
        let full = faces(1., fields(1., 1., 0.)).unwrap();
        assert_eq!(full[2..4], [1.0773502691896257, 0.]);
    }

    #[test]
    fn stable_first_period_and_bounds() {
        let data = faces(2., fields(1., 1., 0.)).unwrap();
        assert_eq!(data.len(), 48);
        assert_eq!(data[0..2], [0., 0.]);
        assert_eq!(data[36..38], [1., 1.]);
        assert!(faces(2., fields(0., 1., 0.)).unwrap().is_empty());
        for req in [
            fields(-1., 2., 0.),
            fields(1.5, 2., 0.),
            fields(1., 1., f64::INFINITY),
            fields(210., 210., 0.),
        ] {
            assert_eq!(faces(1., req), None);
        }
        for scale in [f64::NAN, f64::MAX, 0., -1.] {
            assert_eq!(faces(scale, fields(1., 1., 0.)), None);
        }
    }
}
