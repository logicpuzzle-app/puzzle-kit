//! Axial and staggered input grids for the installed Engine pack.
//! All offsets are local to one request, never persistent cell IDs.
pub(crate) mod chords;
use super::Layer;
use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Clone, Copy, Deserialize, PartialEq)]
#[serde(rename_all = "kebab-case")]
enum Rule {
    Tawamurenga,
    PointingAtTheCrowd,
    HoneyCircuit,
    ArrowLoop,
    HexLoop,
    HexTurn,
    BoubaKikiLoop,
    OrnamentedTree,
    RgbLoop,
    TringTring,
    HoneyDozen,
    Slicy,
    TurtleShellLoop,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub(crate) struct Board {
    genre: Rule,
    h: usize,
    w: usize,
    cells: Vec<Value>,
    brick_layout: Option<usize>,
}

type Point = [f64; 2];
type Values = Vec<Option<u16>>;

#[derive(Serialize)]
pub(crate) struct Domain {
    centers: Vec<Option<Point>>,
    outline: Option<[Point; 6]>,
    #[serde(skip_serializing_if = "Option::is_none")]
    mesh: Option<chords::Mesh>,
    pairs: Vec<[usize; 2]>,
    #[serde(flatten)]
    fixed: Channels,
}

#[derive(Serialize)]
pub(crate) struct Channels {
    #[serde(skip_serializing_if = "Option::is_none")]
    shade: Option<Values>,
    #[serde(skip_serializing_if = "Option::is_none")]
    line: Option<Values>,
    #[serde(skip_serializing_if = "Option::is_none")]
    value: Option<Values>,
    #[serde(rename = "vertexLine", skip_serializing_if = "Option::is_none")]
    vertex_line: Option<Values>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Submission {
    board: Board,
    shade: Option<Layer>,
    line: Option<Layer>,
    value: Option<Layer>,
    #[serde(rename = "vertexLine")]
    vertex_line: Option<Layer>,
}

fn axial(h: usize, w: usize, i: usize) -> Option<Point> {
    let (x, y) = (i % w, i / w);
    let trim = (h.min(w) - 1) / 2;
    (trim..=(w + h - 2 - trim))
        .contains(&(x + y))
        .then_some([48.0 * x as f64 + 24.0 * y as f64, 1.5 * radius() * y as f64])
}

fn radius() -> f64 {
    48.0 / 3.0_f64.sqrt()
}

fn neighbors(h: usize, w: usize, centers: &[Option<Point>]) -> Vec<[usize; 2]> {
    let mut pairs = Vec::new();
    // In pack order the later neighbors are east, southwest and southeast.
    for (i, point) in centers.iter().enumerate() {
        if point.is_none() {
            continue;
        }
        let x = i % w;
        let mut add = |j: usize| {
            if centers[j].is_some() {
                pairs.push([i, j]);
            }
        };
        if x + 1 < w {
            add(i + 1)
        }
        if i + w < h * w {
            if x > 0 {
                add(i + w - 1)
            }
            add(i + w);
        }
    }
    pairs
}

#[derive(Serialize)]
pub(crate) struct Side {
    pub(crate) cells: [usize; 2],
    ends: [Point; 2],
}

/// A side belongs to the two original matrix locations. Its drawn segment
/// is perpendicular to their link and ends at the two common corners.
pub(crate) fn sides([h, w]: [usize; 2]) -> Option<Vec<Side>> {
    if !(1..=50).contains(&h) || !(1..=50).contains(&w) {
        return None;
    }
    let centers = (0..h * w).map(|i| axial(h, w, i)).collect::<Vec<_>>();
    let mut sides = Vec::new();
    for [i, j] in neighbors(h, w, &centers) {
        let [x, y] = centers[i]?;
        let [u, v] = centers[j]?;
        let [a, b] = [(x + u) * 0.5, (y + v) * 0.5];
        let scale = 0.5 / 3.0_f64.sqrt();
        let [dx, dy] = [(y - v) * scale, (u - x) * scale];
        sides.push(Side {
            cells: [i, j],
            ends: [[a - dx, b - dy], [a + dx, b + dy]],
        });
    }
    Some(sides)
}

impl Board {
    pub(crate) fn domain(&self) -> Option<Domain> {
        use Rule::*;
        let (h, w, rule) = (self.h, self.w, self.genre);
        if !(1..=50).contains(&h)
            || !(1..=50).contains(&w)
            || self.cells.len() != h * w
            || self
                .brick_layout
                .is_some_and(|layout| rule != Tawamurenga || layout > 3)
        {
            return None;
        }
        let brick = rule == Tawamurenga;
        let layout = self.brick_layout.unwrap_or(3);
        let radius = radius();
        let outline = (!brick).then_some([
            [0.0, -radius],
            [24.0, -0.5 * radius],
            [24.0, 0.5 * radius],
            [0.0, radius],
            [-24.0, 0.5 * radius],
            [-24.0, -0.5 * radius],
        ]);
        // The provider stores a rectangular matrix with null padding.
        // A hole in this mask has no editable target, even when it has a storage cell.
        let mut centers = Vec::with_capacity(h * w);
        for (i, value) in self.cells.iter().enumerate() {
            let (x, y) = (i % w, i / w);
            let point = if brick {
                let shifted = y % 2 == usize::from(layout < 2);
                let active = !shifted || x + 1 < w || !matches!(layout, 0 | 3);
                active.then_some([
                    48.0 * x as f64 + if shifted { 48.0 } else { 24.0 },
                    48.0 * y as f64 + 24.0,
                ])
            } else {
                axial(h, w, i)
            };
            if matches!(rule, HoneyDozen | Slicy)
                && !value.is_null()
                && value != "unused"
                && !(rule == HoneyDozen && matches!(value.as_u64(), Some(1..=9)))
            {
                return None;
            }
            if rule == RgbLoop
                && !value.is_null()
                && !matches!(
                    value.as_str(),
                    Some(
                        "red"
                            | "green"
                            | "blue"
                            | "yellow"
                            | "cyan"
                            | "magenta"
                            | "white"
                            | "unused"
                    )
                )
                && !arrow(value)
            {
                return None;
            }
            if point.is_none() && !value.is_null() {
                return None;
            }
            centers.push(point);
        }
        let value = (rule == HoneyDozen).then(|| {
            self.cells
                .iter()
                .enumerate()
                .map(|(i, c)| {
                    if centers[i].is_none() || c == "unused" {
                        Some(0)
                    } else {
                        c.as_u64().map(|n| n as u16)
                    }
                })
                .collect()
        });
        let shade = matches!(rule, Tawamurenga | PointingAtTheCrowd | RgbLoop | Slicy).then(|| {
            self.cells
                .iter()
                .enumerate()
                .map(|(i, c)| {
                    let given = if rule == RgbLoop {
                        arrow(c)
                    } else {
                        !c.is_null()
                    };
                    (centers[i].is_none() || c == "unused" || given).then_some(0)
                })
                .collect()
        });
        let mut pairs = Vec::new();
        let line = (!matches!(
            rule,
            Tawamurenga | PointingAtTheCrowd | Slicy | HoneyDozen | TurtleShellLoop
        ))
        .then(|| {
            pairs = neighbors(h, w, &centers);
            let blocked = |c: &Value| {
                c == "unused"
                    || match rule {
                        HoneyCircuit => c == "white" || c == "black",
                        ArrowLoop => c == "cross",
                        HexLoop => c.is_number(),
                        RgbLoop => arrow(c),
                        _ => false,
                    }
            };
            pairs
                .iter()
                .map(|&[a, b]| (blocked(&self.cells[a]) || blocked(&self.cells[b])).then_some(0))
                .collect()
        });
        let (mesh, vertex_line) = if rule == TurtleShellLoop {
            let (m, f) = chords::mesh(w, &self.cells, &centers)?;
            (Some(m), Some(f))
        } else {
            (None, None)
        };
        Some(Domain {
            mesh,
            centers,
            outline,
            pairs,
            fixed: Channels {
                shade,
                line,
                value,
                vertex_line,
            },
        })
    }
}

fn arrow(value: &Value) -> bool {
    let Some((dir, n)) = value.as_str().and_then(|v| v.split_once(':')) else {
        return false;
    };
    matches!(
        dir,
        "right" | "down" | "down-left" | "left" | "up" | "up-right"
    ) && matches!(n.as_bytes(), [b'0'..=b'9'] | [b'1', b'0'..=b'2'])
}

impl Submission {
    pub(crate) fn project(self) -> Option<Channels> {
        let fixed = self.board.domain()?.fixed;
        let max = match self.board.genre {
            Rule::RgbLoop => 3,
            Rule::BoubaKikiLoop => 2,
            _ => 1,
        };
        if let (Some(a), Some(b)) = (&self.shade, &self.line)
            && a.phase != b.phase
        {
            return None;
        }
        fn channel(
            input: Option<Layer>,
            fixed: Option<Values>,
            max: u16,
        ) -> Option<Option<Values>> {
            match (input, fixed) {
                (None, None) => Some(None),
                (Some(layer), Some(expected)) => {
                    let allowed = (max > 1).then(|| (1..=max).chain([0]).collect::<Vec<_>>());
                    if layer.fixed != expected || layer.max != max || layer.allowed != allowed {
                        return None;
                    }
                    layer.project_bounded(expected.len()).map(Some)
                }
                _ => None,
            }
        }
        Some(Channels {
            shade: channel(self.shade, fixed.shade, 1)?,
            line: channel(self.line, fixed.line, max)?,
            vertex_line: channel(self.vertex_line, fixed.vertex_line, 1)?,
            value: match (self.value, fixed.value) {
                (None, None) => None,
                (Some(layer), Some(expected))
                    if layer.max == 9
                        && layer.fixed == expected
                        && layer.allowed == Some((1..=9).collect()) =>
                {
                    Some(layer.project_bounded(expected.len())?)
                }
                _ => return None,
            },
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn internal_sides_join_the_same_pairs_as_lines_in_all_three_directions() {
        for (h, w) in [(1, 1), (1, 7), (7, 1), (3, 3), (5, 6), (6, 5), (50, 50)] {
            let sides = sides([h, w]).unwrap();
            let board = grid(Rule::HoneyCircuit, h, w).domain().unwrap();
            assert_eq!(sides.len(), board.pairs.len());
            for (side, pair) in sides.iter().zip(board.pairs) {
                assert_eq!(side.cells, pair);
                let [[a, b], [c, d]] = side.ends;
                assert!(((a - c).hypot(b - d) - radius()).abs() < 1e-8);
                for i in pair {
                    let [x, y] = board.centers[i].unwrap();
                    for [u, v] in side.ends {
                        assert!(((x - u).hypot(y - v) - radius()).abs() < 1e-8);
                    }
                }
            }
        }
        let grid = sides([5, 5]).unwrap();
        assert_eq!(grid.len(), 42);
        assert_eq!(grid[0].cells, [2, 3]);
        assert_eq!(grid[0].ends[0][0], 120.0);
        assert!(sides([0, 2]).is_none() && sides([51, 1]).is_none());
    }

    #[test]
    fn honey_dozen_keeps_the_digits_separate_from_gaps() {
        let mut p = grid(Rule::HoneyDozen, 3, 3);
        p.cells[4] = json!(9);
        p.cells[5] = json!("unused");
        let b = p.domain().unwrap();
        assert_eq!(
            b.fixed.value.unwrap(),
            [
                Some(0),
                None,
                None,
                None,
                Some(9),
                Some(0),
                None,
                None,
                Some(0)
            ]
        );
        assert!(b.fixed.shade.is_none() && b.fixed.line.is_none());
        for v in [json!(0), json!(10), json!("2"), json!(true)] {
            p.cells[3] = v;
            assert!(p.domain().is_none());
        }
        let mut p = grid(Rule::Slicy, 3, 3);
        p.cells[4] = json!("unused");
        assert_eq!(p.domain().unwrap().fixed.shade.unwrap()[4], Some(0));
        p.cells[4] = json!(1);
        assert!(p.domain().is_none());
    }

    #[test]
    fn digit_answers_validate_givens_and_refuse_zero_or_out_of_range() {
        let payload = json!({"board":{"genre":"honey-dozen","h":1,"w":2,"cells":[3,null]},
            "value":{"phase":"check","max":9,"allowed":[1,2,3,4,5,6,7,8,9],"values":[null,9],"fixed":[3,null]}});
        let project = |raw| serde_json::from_value::<Submission>(raw).unwrap().project();
        assert_eq!(
            project(payload.clone()).unwrap().value.unwrap(),
            [Some(3), Some(9)]
        );
        for (key, v) in [
            ("/value/values/1", json!(0)),
            ("/value/values/1", json!(10)),
            ("/value/values/0", json!(3)),
            ("/value/max", json!(8)),
            ("/value/allowed", json!(null)),
            ("/value/fixed/0", json!(2)),
        ] {
            let mut altered = payload.clone();
            *altered.pointer_mut(key).unwrap() = v;
            assert!(project(altered).is_none());
        }
    }

    fn grid(genre: Rule, h: usize, w: usize) -> Board {
        Board {
            genre,
            h,
            w,
            cells: vec![Value::Null; h * w],
            brick_layout: None,
        }
    }

    #[test]
    fn active_faces_and_shared_sides_are_in_axial_order() {
        let d = grid(Rule::HexLoop, 3, 3).domain().unwrap();
        assert_eq!(d.centers[0], None);
        assert_eq!(d.centers[8], None);
        assert_eq!(d.centers[1], Some([48.0, 0.0]));
        assert_eq!(d.centers[4].unwrap()[0], 72.0);
        assert_eq!(
            d.pairs,
            [
                [1, 2],
                [1, 3],
                [1, 4],
                [2, 4],
                [2, 5],
                [3, 4],
                [3, 6],
                [4, 5],
                [4, 6],
                [4, 7],
                [5, 7],
                [6, 7]
            ]
        );
        assert_eq!(d.fixed.line, Some(vec![None; 12]));
        assert!(d.fixed.shade.is_none());
        assert_eq!(
            grid(Rule::HexTurn, 3, 1).domain().unwrap().pairs,
            [[0, 1], [1, 2]]
        );
        assert_eq!(
            grid(Rule::HexTurn, 1, 3).domain().unwrap().pairs,
            [[0, 1], [1, 2]]
        );
        assert_eq!(grid(Rule::HexTurn, 4, 4).domain().unwrap().pairs.len(), 29);
    }

    #[test]
    fn all_four_brick_layouts_move_the_right_padding_with_the_shift() {
        let mut p = grid(Rule::Tawamurenga, 2, 3);
        for (layout, x, gap) in [
            (0, 24.0, Some(5)),
            (1, 24.0, None),
            (2, 48.0, None),
            (3, 48.0, Some(2)),
        ] {
            p.brick_layout = Some(layout);
            let d = p.domain().unwrap();
            assert_eq!(d.centers[0].unwrap()[0], x);
            assert_eq!(d.centers.iter().position(Option::is_none), gap);
            assert_eq!(d.fixed.shade.unwrap().iter().position(Option::is_some), gap);
            assert!(d.outline.is_none() && d.pairs.is_empty() && d.fixed.line.is_none());
        }
        p.cells[2] = json!(0);
        assert!(p.domain().is_none());
        p.brick_layout = Some(2);
        assert_eq!(p.domain().unwrap().fixed.shade.unwrap()[2], Some(0));
        p.brick_layout = Some(4);
        assert!(p.domain().is_none());
    }

    #[test]
    fn arrow_counts_are_canonical_and_only_use_six_directions() {
        let mut p = grid(Rule::RgbLoop, 1, 1);
        for c in [
            "left:0",
            "up:4",
            "right:9",
            "down:10",
            "down-left:11",
            "up-right:12",
        ] {
            p.cells[0] = json!(c);
            assert_eq!(p.domain().unwrap().fixed.shade.unwrap(), [Some(0)]);
        }
        for c in [
            "up-left:0",
            "down-right:4",
            "right:13",
            "down:01",
            "down:-1",
            "up:0:0",
            "red:1",
            "",
        ] {
            p.cells[0] = json!(c);
            assert!(p.domain().is_none());
        }
    }

    #[test]
    fn blocks_only_incident_lines_and_uneditable_shading() {
        for (rule, c, locked) in [
            (Rule::HoneyCircuit, json!("white"), true),
            (Rule::ArrowLoop, json!("shaft:3"), false),
            (Rule::ArrowLoop, json!("cross"), true),
            (Rule::HexLoop, json!(0), true),
            (Rule::HexTurn, json!("sharp"), false),
            (Rule::BoubaKikiLoop, json!("unused"), true),
            (Rule::OrnamentedTree, json!("red"), false),
            (Rule::TringTring, json!("unused"), true),
            (Rule::RgbLoop, json!("up-right:0"), true),
            (Rule::RgbLoop, json!("white"), false),
        ] {
            let mut p = grid(rule, 3, 3);
            p.cells[4] = c;
            let d = p.domain().unwrap();
            let fixed = d.fixed.line.unwrap();
            assert_eq!(
                fixed.iter().filter(|f| f.is_some()).count(),
                if locked { 6 } else { 0 }
            );
            for (i, pair) in d.pairs.iter().enumerate() {
                assert_eq!(fixed[i], (locked && pair.contains(&4)).then_some(0));
            }
            if rule == Rule::RgbLoop {
                let shade = d.fixed.shade.unwrap();
                assert_eq!(shade[4], locked.then_some(0));
                assert_eq!(shade[0], Some(0));
            }
        }
        let mut p = grid(Rule::PointingAtTheCrowd, 3, 3);
        p.cells[4] = json!("ray-e-sw");
        let d = p.domain().unwrap();
        assert_eq!(
            d.fixed
                .shade
                .unwrap()
                .iter()
                .filter(|f| f.is_some())
                .count(),
            3
        );
        assert!(d.pairs.is_empty());
    }

    #[test]
    fn rejects_malformed_grids_before_computing_neighbors() {
        for (h, w) in [(0, 1), (1, 0), (51, 2), (2, 51)] {
            assert!(grid(Rule::HexLoop, h, w).domain().is_none());
        }
        let mut p = grid(Rule::HexLoop, 5, 3);
        p.cells[0] = json!("unused");
        assert!(p.domain().is_none());
        p.cells[0] = Value::Null;
        p.brick_layout = Some(1);
        assert!(p.domain().is_none());
        p.brick_layout = None;
        p.cells.pop();
        assert!(p.domain().is_none());
    }

    #[test]
    fn rgb_layers_reject_inconsistent_phases_masks_and_palettes() {
        let request = json!({
            "board":{"genre":"rgb-loop","h":1,"w":2,"cells":[null,null]},
            "shade":{"phase":"check","max":1,"values":[1,null],"fixed":[null,null]},
            "line":{"phase":"check","max":3,"allowed":[1,2,3,0],"values":[3],"fixed":[null]}
        });
        let project = |raw| serde_json::from_value::<Submission>(raw).unwrap().project();
        let result = project(request.clone()).unwrap();
        assert_eq!(result.shade.unwrap(), [Some(1), None]);
        assert_eq!(result.line.unwrap(), [Some(3)]);
        for (path, v) in [
            ("/line/phase", json!("judge")),
            ("/shade", Value::Null),
            ("/line/max", json!(2)),
            ("/line/values/0", json!(4)),
            ("/shade/fixed/1", json!(0)),
            ("/line/allowed", json!([1, 2, 3])),
        ] {
            let mut bad = request.clone();
            *bad.pointer_mut(path).unwrap() = v;
            assert!(project(bad).is_none());
        }
        let mut bad = request;
        bad["board"]["cells"][0] = json!("left:1");
        bad["line"]["fixed"][0] = json!(0);
        bad["shade"]["fixed"][0] = json!(0);
        assert!(project(bad).is_none());
    }
}
