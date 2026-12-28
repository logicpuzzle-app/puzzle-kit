//! Diagonals belong to a face and two local corners. Shared vertices are
//! deduplicated with exact axial offsets, before calculating display pixels.
use super::{Point, Values};
use serde::Serialize;
use serde_json::Value;
use std::collections::BTreeMap;

const CORNERS: [(i32, i32); 6] = [(0, -2), (1, -1), (1, 1), (0, 2), (-1, 1), (-1, -1)];
const CHORDS: [([usize; 2], &str); 9] = [
    ([0, 2], "diag-02"),
    ([0, 3], "diag-03"),
    ([0, 4], "diag-04"),
    ([1, 3], "diag-13"),
    ([1, 4], "diag-14"),
    ([1, 5], "diag-15"),
    ([2, 4], "diag-24"),
    ([2, 5], "diag-25"),
    ([3, 5], "diag-35"),
];

fn mask(clue: &Value) -> Option<u16> {
    if clue.is_null() {
        return Some(0);
    }
    let s = clue.as_str()?;
    if let Some(index) = CHORDS.iter().position(|(_, name)| *name == s) {
        return Some(1 << index);
    }
    let digits = s.strip_prefix("chords:")?;
    if digits.starts_with('0') || digits.len() > 3 || !digits.bytes().all(|d| d.is_ascii_digit()) {
        return None;
    }
    let n = digits.parse::<u16>().ok()?;
    (1..512).contains(&n).then_some(n)
}

#[derive(Serialize)]
pub(crate) struct Toggle {
    clue: Value,
}
pub(crate) fn toggle([old, tool]: [Value; 2]) -> Option<Toggle> {
    let bit = CHORDS
        .iter()
        .position(|(_, name)| Some(*name) == tool.as_str())?;
    let n = mask(&old)? ^ (1 << bit);
    let clue = match n.count_ones() {
        0 => Value::Null,
        1 => Value::from(CHORDS[n.trailing_zeros() as usize].1),
        _ => Value::from(format!("chords:{n}")),
    };
    Some(Toggle { clue })
}

#[derive(Serialize)]
struct Segment {
    owner: usize,
    tool: &'static str,
    corners: [usize; 2],
    vertices: [usize; 2],
}
#[derive(Serialize)]
pub(super) struct Mesh {
    points: Vec<Point>,
    segments: Vec<Segment>,
}
pub(super) fn mesh(w: usize, cells: &[Value], centers: &[Option<Point>]) -> Option<(Mesh, Values)> {
    // The pack enumerates vertices from top to bottom, then left to right.
    let mut index = BTreeMap::new();
    let mut faces = Vec::new();
    for (i, center) in centers.iter().enumerate() {
        if center.is_none() {
            continue;
        }
        let (x, y) = ((i % w) as i32, (i / w) as i32);
        let corners = CORNERS.map(|(dx, dy)| {
            let point = (3 * y + dy, 2 * x + y + dx);
            index.insert(point, 0);
            point
        });
        faces.push((i, corners, mask(cells.get(i)?)?));
    }
    let mut points = Vec::with_capacity(index.len());
    for (&(y, x), slot) in &mut index {
        *slot = points.len();
        points.push([x as f64 * 24., y as f64 * 24. / 3.0_f64.sqrt()]);
    }
    let mut segments = Vec::with_capacity(faces.len() * CHORDS.len());
    let mut fixed = Vec::with_capacity(faces.len() * CHORDS.len());
    for (owner, coords, m) in faces {
        let vertices = coords.map(|p| index[&p]);
        for (bit, (corners, tool)) in CHORDS.into_iter().enumerate() {
            segments.push(Segment {
                owner,
                tool,
                corners,
                vertices: corners.map(|j| vertices[j]),
            });
            fixed.push((m & (1 << bit) != 0).then_some(1));
        }
    }
    Some((Mesh { points, segments }, fixed))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::collections::BTreeSet;

    #[test]
    fn all_nine_tools_toggle_without_disturbing_other_chords() {
        for n in 0..512 {
            let clue = if n == 0 {
                Value::Null
            } else {
                json!(format!("chords:{n}"))
            };
            for (k, (_, name)) in CHORDS.iter().enumerate() {
                let next = toggle([clue.clone(), json!(name)]).unwrap().clue;
                assert_eq!(mask(&next), Some(n ^ (1 << k)));
                let back = toggle([next, json!(name)]).unwrap().clue;
                assert_eq!(mask(&back), Some(n));
            }
        }
        for bad in [
            json!("chords:00"),
            json!("chords:+1"),
            json!("chords:012"),
            json!("chords:512"),
            json!(0),
            json!("diag-10"),
        ] {
            assert!(toggle([bad.clone(), json!("diag-02")]).is_none());
            assert!(toggle([Value::Null, bad]).is_none());
        }
    }

    #[test]
    fn shared_corners_are_single_points_but_diagonals_belong_to_distinct_faces() {
        let mut cells = vec![Value::Null; 9];
        cells[1] = json!("chords:258");
        cells[2] = json!("diag-02");
        let centers: Vec<_> = (0..9).map(|i| super::super::axial(3, 3, i)).collect();
        let (shape, fixed) = mesh(3, &cells, &centers).unwrap();
        assert_eq!(shape.points.len(), 24);
        assert_eq!(shape.segments.len(), 63);
        assert_eq!(shape.segments[0].vertices, [0, 6]);
        assert_eq!(shape.segments[1].vertices, [0, 9]);
        assert_eq!(shape.segments[0].owner, 1);
        assert_eq!(shape.segments[9].owner, 2);
        assert_eq!(
            fixed
                .iter()
                .enumerate()
                .filter(|(_, v)| v.is_some())
                .map(|(i, _)| i)
                .collect::<Vec<_>>(),
            [1, 8, 9]
        );
        let mut seen = BTreeSet::new();
        for entry in shape.segments {
            let mut endpoints = entry.vertices;
            endpoints.sort();
            assert!(endpoints[0] != endpoints[1] && seen.insert(endpoints));
        }
    }
}
