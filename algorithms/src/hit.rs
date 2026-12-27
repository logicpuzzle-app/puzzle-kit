//! Pointer queries are frequent and use a flat, little-endian data slice.
//! A pick never depends on a previous board. Read unaligned bytes safely,
//! including when the buffer was previously sized for a JSON response.

type Point = [f64; 2];

fn number(bytes: &mut &[u8]) -> Option<f64> {
    let (n, rest) = bytes.split_first_chunk::<8>()?;
    *bytes = rest;
    let value = f64::from_le_bytes(*n);
    value.is_finite().then_some(value)
}

fn point(bytes: &mut &[u8]) -> Option<Point> {
    Some([number(bytes)?, number(bytes)?])
}

// Keep the original half-open ray convention on shared sides. Evaluate
// the last-to-first side in the same direction as every other side.
fn contains([x, y]: Point, mut ring: &[u8]) -> Option<bool> {
    if ring.len() < 48 || !ring.len().is_multiple_of(16) {
        return None;
    }
    let mut prev = point(&mut &ring[ring.len() - 16..])?;
    let mut inside = false;
    while !ring.is_empty() {
        let [a, b] = point(&mut ring)?;
        if (b > y) != (prev[1] > y) {
            let intercept = (prev[0] - a) * (y - b) / (prev[1] - b) + a;
            if !intercept.is_finite() {
                return None;
            }
            inside ^= x < intercept;
        }
        prev = [a, b];
    }
    Some(inside)
}

/// 0: repeated positions. 1: centers followed by the number of corners and
/// their positions. 2: one standalone polygon. 3: require exactly one
/// position in the closed release disk. The return value is a local
/// zero-based slot, -1 for no unique hit, or None on malformed input.
pub fn hit_test(kind: u32, at: Point, radius: f64, mut data: &[u8]) -> Option<i32> {
    if kind > 3 || !at.iter().all(|v| v.is_finite()) || radius.is_nan() || radius < 0.0 {
        return None;
    }
    if kind == 2 {
        return Some(if contains(at, data)? { 0 } else { -1 });
    }
    let mut inside = None;
    let mut best = -1;
    let mut limit = radius;
    let mut index = 0i32;
    while !data.is_empty() {
        let [x, y] = point(&mut data)?;
        if kind == 1 {
            let n = number(&mut data)?;
            if n < 3.0 || n > (data.len() / 16) as f64 || n.trunc() != n {
                return None;
            }
            let (ring, rest) = data.split_at((n as usize) * 16);
            data = rest;
            if contains(at, ring)? {
                // Overlapping cells do not define a unique target.
                inside = Some(if inside.is_some() { -1 } else { index });
            }
        }
        if kind == 3 || inside.is_none() {
            let dx = at[0] - x;
            let dy = at[1] - y;
            let distance = (dx * dx + dy * dy).sqrt();
            if !distance.is_finite() {
                return None;
            }
            if kind == 3 {
                if distance <= radius {
                    inside = Some(if inside.is_some() { -1 } else { index });
                }
            } else if distance < limit {
                limit = distance;
                best = index;
            } else if distance == limit {
                best = -1;
            }
        }
        index = index.checked_add(1)?;
    }
    Some(inside.unwrap_or(best))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pack(values: &[f64]) -> Vec<u8> {
        values.iter().flat_map(|v| v.to_le_bytes()).collect()
    }
    const SQUARE: &[f64] = &[0., 0., 2., 0., 2., 2., 0., 2.];

    #[test]
    fn closed_disk_requires_one_mark_even_if_the_closest_is_unique() {
        let at = [0., 0.];
        let pick = |xs: &[f64]| hit_test(3, at, 5., &pack(xs));
        assert_eq!(pick(&[]), Some(-1));
        assert_eq!(pick(&[7., 0., 3., 4.]), Some(1));
        assert_eq!(pick(&[3., 4., 0., 0.]), Some(-1));
        assert_eq!(pick(&[0., 0., 1., 0., 3., 4.]), Some(-1));
        assert_eq!(pick(&[0., 0., 1., 0., f64::INFINITY, 3.]), None);
    }

    #[test]
    fn ray_is_half_open_and_handles_concave_boundaries() {
        let ring = pack(SQUARE);
        for (at, answer) in [
            ([0., 0.], 0),
            ([1., 0.], 0),
            ([1., 2.], -1),
            ([2., 1.], -1),
            ([1., 1.], 0),
        ] {
            assert_eq!(hit_test(2, at, 0., &ring), Some(answer));
        }
        let concave = pack(&[0., 0., 0., 4., 1., 4., 1., 1., 4., 1., 4., 0.]);
        assert_eq!(hit_test(2, [0.5, 3.], 0., &concave), Some(0));
        assert_eq!(hit_test(2, [2., 2.], 0., &concave), Some(-1));
    }

    #[test]
    fn require_a_unique_candidate_strictly_closer_than_the_radius() {
        let positions = pack(&[1., 0., -1., 0., 0., 0., 0., 0.]);
        for (at, r, expected) in [
            ([0., 0.], 1., -1),
            ([2., 0.], 1., -1),
            ([-2., 0.], 1.01, 1),
            ([0.5, 0.], f64::INFINITY, -1),
            ([1., 0.], 0., -1),
        ] {
            assert_eq!(hit_test(0, at, r, &positions), Some(expected));
        }
        assert_eq!(
            hit_test(0, [0., 0.], 10., &pack(&[1., 2., -1., 2., 0., 0.])),
            Some(2)
        );
    }

    #[test]
    fn polygon_precedes_snap_then_rejects_overlapping_interiors() {
        let one = [pack(&[1., 1., 4.]), pack(SQUARE)].concat();
        assert_eq!(hit_test(1, [0.1, 0.2], 0., &one), Some(0));
        assert_eq!(hit_test(1, [3., 1.], 2., &one), Some(-1));
        assert_eq!(hit_test(1, [3., 1.], 3., &one), Some(0));
        assert_eq!(hit_test(1, [1., 1.], 10., &one.repeat(2)), Some(-1));
    }

    #[test]
    fn validates_the_whole_request_even_after_a_match() {
        for n in [-1., 0., 2., 3.5, 5., f64::MAX, f64::NAN] {
            let cell = [pack(&[1., 1., n]), pack(SQUARE)].concat();
            assert_eq!(hit_test(1, [1., 1.], 2., &cell), None);
        }
        let mut bytes = [pack(&[1., 1., 4.]), pack(SQUARE)].concat();
        bytes.push(0);
        assert_eq!(hit_test(1, [1., 1.], 2., &bytes), None);
        assert_eq!(
            hit_test(0, [0., 0.], 1., &pack(&[0., 0., 1., f64::NAN])),
            None
        );
        assert_eq!(hit_test(2, [0., 0.], 1., &bytes), None);
        assert_eq!(hit_test(4, [0., 0.], 1., &[]), None);
        assert_eq!(hit_test(0, [f64::INFINITY, 0.], 1., &[]), None);
    }
}
