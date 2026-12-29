//! Segment slots in the installed engine. Coordinates and offsets here
//! belong only to a single projection. Kit resolves the actual vertex IDs.
use super::{Layer, moves::Moves};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeSet;

type Pair = [usize; 2];
type Point = [i32; 2];

#[derive(Clone, Copy, PartialEq, Deserialize)]
#[serde(rename_all = "kebab-case")]
enum Rule {
    Kouchoku,
    Unparalleled,
    Oddstitch,
    TajMahal,
    Unrectangles,
    Untangram,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) struct Board {
    genre: Rule,
    h: usize,
    w: usize,
    cells: Vec<Value>,
    vertex_clues: Option<Vec<Value>>,
}

#[derive(Serialize)]
pub(crate) struct Domain {
    pairs: Vec<Pair>,
    fixed: Vec<Option<u16>>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Submission {
    board: Board,
    layer: Layer,
}

impl Submission {
    pub(crate) fn project(self) -> Option<Vec<Option<u16>>> {
        let domain = self.board.domain()?;
        let layer = self.layer;
        if layer.max != 1 || layer.allowed.is_some() || layer.fixed != domain.fixed {
            return None;
        }
        layer.project_bounded(domain.pairs.len())
    }
}

fn primitive(mut a: usize, mut b: usize) -> bool {
    while b != 0 {
        (a, b) = (b, a % b);
    }
    a == 1
}

impl Board {
    pub(crate) fn domain(&self) -> Option<Domain> {
        if !(1..=50).contains(&self.h)
            || !(1..=50).contains(&self.w)
            || self.cells.len() != self.h * self.w
        {
            return None;
        }
        let stride = self.w + 1;
        let n = stride * (self.h + 1);
        let marked = self.vertex_clues.as_deref().unwrap_or_default();
        if self.vertex_clues.is_some()
            && (marked.len() != n
                || !matches!(
                    self.genre,
                    Rule::Kouchoku | Rule::Unparalleled | Rule::TajMahal
                ))
        {
            return None;
        }
        let pairs = match self.genre {
            Rule::Kouchoku | Rule::Unparalleled => {
                let mut ends = Vec::new();
                for (i, c) in marked.iter().enumerate() {
                    if c.is_null() {
                        continue;
                    }
                    let letter = c
                        .as_str()
                        .is_some_and(|s| s.len() == 1 && s.as_bytes()[0].is_ascii_uppercase());
                    if (c != "dot" && !(self.genre == Rule::Kouchoku && letter))
                        || ends.len() >= 256
                    {
                        return None;
                    }
                    ends.push(i);
                }
                let mut pairs = Vec::new();
                for (i, &a) in ends.iter().enumerate() {
                    pairs.extend(ends[i + 1..].iter().map(|&b| [a, b]));
                }
                pairs
            }
            Rule::Oddstitch => Moves::knight_vertices(self.h, self.w)?,
            // The three dense layouts are bounded before enumerating pairs
            // (including very long, narrow grids).
            _ if n > 256 => return None,
            Rule::TajMahal => self.square_sides(marked)?,
            Rule::Unrectangles | Rule::Untangram => {
                let mut pairs = Vec::new();
                for a in 0..n {
                    for b in a + 1..n {
                        if primitive((a % stride).abs_diff(b % stride), b / stride - a / stride) {
                            pairs.push([a, b]);
                        }
                    }
                }
                pairs
            }
        };
        let fixed = if matches!(self.genre, Rule::Unrectangles | Rule::Untangram) {
            pairs.iter().map(|&edge| self.side(edge)).collect()
        } else {
            vec![None; pairs.len()]
        };
        Some(Domain { pairs, fixed })
    }

    // Only a unit segment can have a cell on each side. One live side
    // fixes a boundary, two empty sides fix a gap. Oblique segments never
    // become board edges.
    fn side(&self, [a, b]: Pair) -> Option<u16> {
        let width = self.w + 1;
        let (x, y) = (a % width, a / width);
        let live =
            |x: usize, y: usize| x < self.w && y < self.h && self.cells[y * self.w + x] != "unused";
        let before = if b == a + width {
            x > 0 && live(x - 1, y)
        } else if b == a + 1 && b / width == y {
            y > 0 && live(x, y - 1)
        } else {
            return None;
        };
        let after = live(x, y);
        match (before, after) {
            (true, true) => None,
            (false, false) => Some(0),
            _ => Some(1),
        }
    }

    // Taj Mahal accepts sides of squares centered on a clue. Using
    // half-cell units keeps both cell and vertex centers integral.
    fn square_sides(&self, marked: &[Value]) -> Option<Vec<Pair>> {
        let mut centers = Vec::new();
        for (values, stride, offset) in [(&self.cells[..], self.w, 1), (marked, self.w + 1, 0)] {
            for (i, c) in values.iter().enumerate() {
                if c.is_null() {
                    continue;
                }
                if c != "circle" && !c.as_u64().is_some_and(|n| n <= 8) {
                    return None;
                }
                centers.push([
                    2 * (i % stride) as i32 + offset,
                    2 * (i / stride) as i32 + offset,
                ]);
            }
        }
        let mut sides = BTreeSet::new();
        // Start at the first corner in provider order. Rotations supply
        // the other three. Ignore squares touching or enclosing any other center.
        for &[cx, cy] in &centers {
            for y in 0..=self.h as i32 {
                for x in 0..=self.w as i32 {
                    let (dx, dy) = (2 * x - cx, 2 * y - cy);
                    if dy >= 0 || dx.abs() > -dy || dx == -dy {
                        continue;
                    }
                    let corners = [
                        [2 * x, 2 * y],
                        [cx - dy, cy + dx],
                        [cx - dx, cy - dy],
                        [cx + dy, cy - dx],
                    ];
                    let valid = |[u, v]: Point| {
                        u >= 0 && u <= 2 * self.w as i32 && v >= 0 && v <= 2 * self.h as i32
                    };
                    if !corners.iter().copied().all(valid) {
                        continue;
                    }
                    let inside = |&[u, v]: &Point| {
                        if [u, v] == [cx, cy] {
                            return false;
                        }
                        // Project onto the two perpendicular side directions.
                        let (p, q) = (dx - dy, dx + dy);
                        let (s, t) = (u - cx, v - cy);
                        let limit = dx * dx + dy * dy;
                        (p * s + q * t).abs() <= limit && (q * s - p * t).abs() <= limit
                    };
                    if centers.iter().any(inside) {
                        continue;
                    }
                    let ids = corners.map(|[u, v]| v as usize / 2 * (self.w + 1) + u as usize / 2);
                    for i in 0..4 {
                        let (a, b) = (ids[i], ids[(i + 1) % 4]);
                        sides.insert([a.min(b), a.max(b)]);
                    }
                }
            }
        }
        Some(sides.into_iter().collect())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn blank(genre: Rule, h: usize, w: usize) -> Board {
        Board {
            genre,
            h,
            w,
            cells: vec![Value::Null; h * w],
            vertex_clues: None,
        }
    }

    #[test]
    fn marks_use_only_printed_vertices_and_reindex_with_the_problem() {
        let mut board = blank(Rule::Kouchoku, 1, 2);
        assert!(board.domain().unwrap().pairs.is_empty());
        board.vertex_clues = Some(vec![
            json!("A"),
            Value::Null,
            json!("dot"),
            Value::Null,
            json!("B"),
            Value::Null,
        ]);
        assert_eq!(board.domain().unwrap().pairs, [[0, 2], [0, 4], [2, 4]]);
        board.vertex_clues.as_mut().unwrap()[1] = json!("dot");
        assert_eq!(
            board.domain().unwrap().pairs,
            [[0, 1], [0, 2], [0, 4], [1, 2], [1, 4], [2, 4]]
        );
        board.genre = Rule::Unparalleled;
        assert!(board.domain().is_none());
        let marks = board.vertex_clues.as_mut().unwrap();
        marks[0] = Value::Null;
        marks[4] = json!("dot");
        assert_eq!(board.domain().unwrap().pairs, [[1, 2], [1, 4], [2, 4]]);
        board.vertex_clues.as_mut().unwrap().pop();
        assert!(board.domain().is_none());
    }

    #[test]
    fn oddstitch_uses_the_whole_vertex_rectangle_in_order() {
        for (h, w) in [(1, 2), (2, 1), (3, 7), (6, 4)] {
            let width = w + 1;
            let count = width * (h + 1);
            let mut expected = Vec::new();
            for a in 0usize..count {
                for b in a + 1..count {
                    if (a % width).abs_diff(b % width) * (b / width - a / width) == 2 {
                        expected.push([a, b]);
                    }
                }
            }
            assert_eq!(
                blank(Rule::Oddstitch, h, w).domain().unwrap().pairs,
                expected
            );
        }
        let board = blank(Rule::Oddstitch, 50, 50).domain().unwrap();
        assert_eq!(board.pairs.len(), 4 * 49 * 50);
        assert!(board.pairs.contains(&[2547, 2600]));
    }

    #[test]
    fn oblique_segments_stop_at_intermediate_lattice_points() {
        let block = blank(Rule::Untangram, 2, 3).domain().unwrap();
        for pair in [[0, 1], [0, 4], [0, 5], [0, 6], [0, 11], [3, 8]] {
            assert!(block.pairs.contains(&pair));
        }
        for pair in [[0, 2], [0, 3], [0, 8], [0, 10], [3, 9]] {
            assert!(!block.pairs.contains(&pair));
        }
        assert_eq!(block.fixed.iter().filter(|c| **c == Some(1)).count(), 10);
        let mut board = blank(Rule::Unrectangles, 2, 3);
        board.cells[0] = json!("unused");
        let result = board.domain().unwrap();
        assert_eq!(result.pairs, block.pairs);
        let fixed = |pair| result.fixed[result.pairs.iter().position(|p| *p == pair).unwrap()];
        assert_eq!(fixed([0, 1]), Some(0));
        assert_eq!(fixed([0, 4]), Some(0));
        assert_eq!(fixed([1, 5]), Some(1));
        assert_eq!(fixed([4, 5]), Some(1));
        assert_eq!(fixed([0, 5]), None);
        assert_eq!(fixed([2, 6]), None);
        assert_eq!(fixed([2, 3]), Some(1));
    }

    #[test]
    fn square_sides_require_a_unique_center_even_on_a_boundary() {
        let mut board = blank(Rule::TajMahal, 2, 2);
        assert!(board.domain().unwrap().pairs.is_empty());
        board.vertex_clues = Some(vec![Value::Null; 9]);
        board.vertex_clues.as_mut().unwrap()[4] = json!("circle");
        // Both the diamond and the entire frame are possible.
        let d = board.domain().unwrap();
        assert_eq!(
            d.pairs,
            [
                [0, 2],
                [0, 6],
                [1, 3],
                [1, 5],
                [2, 8],
                [3, 7],
                [5, 7],
                [6, 8]
            ]
        );
        board.cells[0] = json!(2);
        // Each square either contains or touches the other center.
        assert!(board.domain().unwrap().pairs.is_empty());
        board.vertex_clues = None;
        assert_eq!(
            board.domain().unwrap().pairs,
            [[0, 1], [0, 3], [1, 4], [3, 4]]
        );
        board.cells[0] = json!(9);
        assert!(board.domain().is_none());
    }

    #[test]
    fn segment_submission_checks_fixed_values_and_length_before_mapping() {
        let board = blank(Rule::Untangram, 1, 1);
        let fixed = board.domain().unwrap().fixed;
        let mut arg = json!({"board":{"genre":"untangram","h":1,"w":1,"cells":[null]},
            "layer":{"fixed":fixed,"max":1,"phase":"check","values":[null,null,1,0,null,null]}});
        let project = |arg: Value| serde_json::from_value::<Submission>(arg).ok()?.project();
        assert_eq!(
            project(arg.clone()).unwrap(),
            [Some(1), Some(1), Some(1), Some(0), Some(1), Some(1)]
        );
        let mut bad = arg.clone();
        bad["layer"]["fixed"][0] = Value::Null;
        assert!(project(bad).is_none());
        arg["layer"]["values"][0] = json!(0);
        assert!(project(arg.clone()).is_none());
        arg["layer"]["values"] = json!([null]);
        assert!(project(arg).is_none());
    }

    #[test]
    fn oversized_or_malformed_segment_boards_are_rejected() {
        assert!(blank(Rule::Unrectangles, 16, 16).domain().is_none());
        assert!(blank(Rule::Oddstitch, 51, 1).domain().is_none());
        let mut board = blank(Rule::Kouchoku, 17, 17);
        board.vertex_clues = Some(vec![json!("dot"); 18 * 18]);
        assert!(board.domain().is_none());
        board.vertex_clues = None;
        assert!(board.domain().is_some());
        board.cells.pop();
        assert!(board.domain().is_none());
    }
}
