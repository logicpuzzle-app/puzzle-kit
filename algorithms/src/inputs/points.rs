//! Only provider slots are used here. The editor binds each endpoint to
//! a live cell after resolving the problem, including changes to its dots.
use super::Layer;
use serde::{Deserialize, Serialize};
use serde_json::Value;

// Two directed gestures share one undirected slot. Bound the quadratic
// answer (32,640 pairs) before allocating it, even on a sparse 50x50 board.
const MAX_POINTS: usize = 256;

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "kebab-case")]
enum Rule {
    #[serde(
        alias = "dot-square",
        alias = "dot-triangle",
        alias = "tricky-tour",
        alias = "try-angles"
    )]
    Zukei,
    ZigZag,
    NonCrossing,
    House,
    TectonicSquares,
    DreamSequence,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Board {
    genre: Rule,
    h: usize,
    w: usize,
    cells: Vec<Value>,
}

#[derive(Serialize)]
pub(crate) struct Domain {
    ends: Vec<usize>,
    pairs: Vec<[usize; 2]>,
    line: Vec<Option<u16>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    shade: Option<Vec<Option<u16>>>,
}

impl Board {
    fn ends(&self) -> Option<Vec<usize>> {
        if !(1..=50).contains(&self.h)
            || !(1..=50).contains(&self.w)
            || self.cells.len() != self.h * self.w
        {
            return None;
        }
        let mut ends = Vec::new();
        for (i, value) in self.cells.iter().enumerate() {
            if !value.is_null() {
                let dot = value == "dot";
                let valid = match self.genre {
                    Rule::Zukei => dot,
                    Rule::ZigZag => dot || value == "start" || value == "finish",
                    Rule::NonCrossing | Rule::DreamSequence => {
                        dot || value.as_u64().is_some_and(|v| v > 0)
                    }
                    Rule::House => value == "house",
                    Rule::TectonicSquares => dot || value == "unused",
                };
                if !valid {
                    return None;
                }
            }
            // Tectonic Squares keeps even the blocked pairs in the wire
            // format. Other rules only index pairs of marked cells.
            if matches!(self.genre, Rule::TectonicSquares) || !value.is_null() {
                if ends.len() == MAX_POINTS {
                    return None;
                }
                ends.push(i);
            }
        }
        Some(ends)
    }

    pub(crate) fn domain(self) -> Option<Domain> {
        let ends = self.ends()?;
        let count = ends.len() * ends.len().saturating_sub(1) / 2;
        let mut pairs = Vec::with_capacity(count);
        let mut line = Vec::with_capacity(count);
        for (i, &a) in ends.iter().enumerate() {
            for &b in &ends[i + 1..] {
                pairs.push([a, b]);
                line.push((self.cells[a] == "unused" || self.cells[b] == "unused").then_some(0));
            }
        }
        let shade = matches!(self.genre, Rule::DreamSequence).then(|| {
            self.cells
                .iter()
                .map(|v| v.is_null().then_some(0))
                .collect()
        });
        Some(Domain {
            ends,
            pairs,
            line,
            shade,
        })
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct PointLayers {
    board: Board,
    line: Layer,
    shade: Option<Layer>,
}

#[derive(Serialize)]
pub(crate) struct Projected {
    line: Vec<Option<u16>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    shade: Option<Vec<Option<u16>>>,
}

fn project(layer: Layer, expected: &[Option<u16>]) -> Option<Vec<Option<u16>>> {
    if layer.max != 1 || layer.allowed.is_some() || layer.fixed != expected {
        return None;
    }
    layer.project_bounded(expected.len())
}

impl PointLayers {
    pub(crate) fn project(self) -> Option<Projected> {
        let domain = self.board.domain()?;
        let shade = match (self.shade, domain.shade) {
            (Some(layer), Some(expected)) if layer.phase == self.line.phase => {
                Some(project(layer, &expected)?)
            }
            (None, None) => None,
            _ => return None,
        };
        Some(Projected {
            line: project(self.line, &domain.line)?,
            shade,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn domain(genre: &str, cells: Value) -> Option<Domain> {
        serde_json::from_value::<Board>(json!({"h":2,"w":3,"genre":genre,"cells":cells}))
            .ok()?
            .domain()
    }

    #[test]
    fn dots_follow_the_edited_board_in_provider_order() {
        for genre in [
            "dot-square",
            "dot-triangle",
            "tricky-tour",
            "try-angles",
            "zukei",
        ] {
            assert!(
                domain(genre, json!([null, null, null, null, null, null]))
                    .unwrap()
                    .pairs
                    .is_empty()
            );
            let d = domain(genre, json!([null, "dot", null, "dot", null, "dot"])).unwrap();
            assert_eq!(d.ends, [1, 3, 5]);
            assert_eq!(d.pairs, [[1, 3], [1, 5], [3, 5]]);
            assert_eq!(d.line, [None; 3]);
            assert!(d.shade.is_none());
            let after = domain(genre, json!(["dot", "dot", null, "dot", null, "dot"])).unwrap();
            assert_eq!(after.pairs[3..], d.pairs);
        }
        for (genre, a, b) in [
            ("house", json!("house"), json!("house")),
            ("zig-zag", json!("start"), json!("finish")),
            ("non-crossing", json!(7), json!("dot")),
        ] {
            assert_eq!(
                domain(genre, json!([a, null, null, null, null, b]))
                    .unwrap()
                    .pairs,
                [[0, 5]]
            );
        }
    }

    #[test]
    fn fixed_masks_are_separate_and_strict() {
        let d = domain(
            "tectonic-squares",
            json!(["dot", "unused", null, null, null, null]),
        )
        .unwrap();
        assert_eq!(d.pairs.len(), 15);
        assert_eq!(d.line.iter().filter(|x| **x == Some(0)).count(), 5);
        for (pair, fixed) in d.pairs.iter().zip(d.line) {
            assert_eq!(fixed, pair.contains(&1).then_some(0));
        }
        let d = domain("dream-sequence", json!([1, null, null, "dot", 2, null])).unwrap();
        assert_eq!(d.pairs, [[0, 3], [0, 4], [3, 4]]);
        assert_eq!(
            d.shade.unwrap(),
            [None, Some(0), Some(0), None, None, Some(0)]
        );
    }

    #[test]
    fn rejects_wrong_clues_and_bounds_before_allocating_pairs() {
        for (genre, bad) in [
            ("house", json!("dot")),
            ("dot-square", json!("start")),
            ("non-crossing", json!(0)),
            ("dream-sequence", json!(false)),
            ("zig-zag", json!("unused")),
            ("tectonic-squares", json!(1)),
        ] {
            assert!(domain(genre, json!([null, null, null, bad, null, null])).is_none());
        }
        assert!(domain("house", json!([null])).is_none());
        let board = |h, w, cells| Board {
            genre: Rule::House,
            h,
            w,
            cells,
        };
        assert!(board(0, 1, vec![]).domain().is_none());
        assert!(board(1, 51, vec![Value::Null; 51]).domain().is_none());
        assert!(
            board(50, 50, vec![Value::Null; 2500])
                .domain()
                .unwrap()
                .pairs
                .is_empty()
        );
        assert!(board(17, 16, vec![json!("house"); 272]).domain().is_none());
        assert_eq!(
            board(16, 16, vec![json!("house"); 256])
                .domain()
                .unwrap()
                .pairs
                .len(),
            32640
        );
    }

    #[test]
    fn shade_and_lines_project_atomically_even_for_incomplete_answers() {
        let input = json!({
            "board":{"h":1,"w":3,"genre":"dream-sequence","cells":["dot",null,3]},
            "shade":{"phase":"check","fixed":[null,0,null],"values":[null,null,1],"max":1},
            "line":{"phase":"check","fixed":[null],"values":[null],"max":1}
        });
        let run = |v| serde_json::from_value::<PointLayers>(v).ok()?.project();
        let got = run(input.clone()).unwrap();
        assert_eq!(got.line, [None]);
        assert_eq!(got.shade.unwrap(), [None, Some(0), Some(1)]);
        for (field, bad) in [
            ("max", json!(2)),
            ("values", json!([2])),
            ("fixed", json!([0])),
            ("values", json!([])),
            ("phase", json!("judge")),
        ] {
            let mut wrong = input.clone();
            wrong["line"][field] = bad;
            assert!(run(wrong).is_none());
        }
        let mut wrong = input.clone();
        wrong["shade"]["values"][1] = json!(0);
        assert!(run(wrong).is_none());
        let mut judge = input.clone();
        judge["line"]["phase"] = json!("judge");
        judge["shade"]["phase"] = json!("judge");
        let got = run(judge).unwrap();
        assert_eq!(got.line, [Some(0)]);
        assert_eq!(got.shade.unwrap(), [Some(0), Some(0), Some(1)]);
        let mut solved = input;
        solved["line"]["phase"] = json!("unique");
        solved["shade"]["phase"] = json!("unique");
        assert!(run(solved.clone()).is_none());
        solved["line"]["values"] = json!([1]);
        solved["shade"]["values"] = json!([0, 0, 1]);
        assert_eq!(
            run(solved.clone()).unwrap().shade.unwrap(),
            [Some(0), None, Some(1)]
        );
        solved["line"]["phase"] = json!("multiple");
        solved["shade"]["phase"] = json!("multiple");
        solved["shade"]["values"][2] = Value::Null;
        assert_eq!(run(solved).unwrap().shade.unwrap(), [Some(0), None, None]);
    }
}
