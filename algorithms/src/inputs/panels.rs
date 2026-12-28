//! Two copies of one rectangular grid. Only the installed provider's
//! ordered local slots and drawing coordinates cross the WASM boundary.
use super::Layer;
use serde::{Deserialize, Deserializer, Serialize};
use serde_json::Value;

pub(super) const MAX_BORDERS: usize = 4 * 50 * 49;

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub(crate) struct Board {
    h: usize,
    w: usize,
    cells: Vec<Value>,
    #[serde(default, deserialize_with = "second")]
    second_cells: Option<Vec<Value>>,
}

// A fresh board can omit the right clues. An explicit null is not an array.
fn second<'de, D: Deserializer<'de>>(d: D) -> Result<Option<Vec<Value>>, D::Error> {
    Vec::deserialize(d).map(Some)
}

#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
enum Panel {
    Left,
    Right,
}

type Point = [f64; 2];

#[derive(Serialize)]
struct Cell {
    panel: Panel,
    local: usize,
    center: Point,
}

#[derive(Serialize)]
struct Border {
    panel: Panel,
    cells: [usize; 2],
    vertices: [usize; 2],
    ends: [Point; 2],
}

#[derive(Serialize)]
pub(crate) struct Domain {
    cells: Vec<Cell>,
    borders: Vec<Border>,
}

impl Board {
    fn border_count(&self) -> Option<usize> {
        let (h, w) = (self.h, self.w);
        if !(1..=50).contains(&h) || !(1..=50).contains(&w) {
            return None;
        }
        let valid = |cells: &Vec<Value>| {
            cells.len() == h * w
                && cells.iter().all(|n| {
                    n.is_null()
                        || n == "question"
                        || n.as_u64().is_some_and(|v| v <= i32::MAX as u64)
                })
        };
        if !valid(&self.cells) || self.second_cells.as_ref().is_some_and(|v| !valid(v)) {
            return None;
        }
        Some(2 * (h * (w - 1) + (h - 1) * w))
    }

    pub(crate) fn domain(&self) -> Option<Domain> {
        let (h, w) = (self.h, self.w);
        let mut borders = Vec::with_capacity(self.border_count()?);
        let mut cells = Vec::with_capacity(2 * h * w);
        for panel in [Panel::Left, Panel::Right] {
            let offset = if panel == Panel::Right {
                w as f64 + 0.6
            } else {
                0.0
            };
            let position =
                |row: usize, col: usize| [(offset + col as f64) * 48.0, (row * 48) as f64];
            for local in 0..h * w {
                let [x, y] = position(local / w, local % w);
                cells.push(Cell {
                    panel,
                    local,
                    center: [x + 24.0, y + 24.0],
                });
            }
            // Each panel has its own horizontal adjacencies, then vertical ones.
            // There is no adjacency between the last and first columns of the panels.
            for across in [true, false] {
                let (dy, dx) = if across { (0, 1) } else { (1, 0) };
                for row in 0..h - dy {
                    for col in 0..w - dx {
                        let a = row * w + col;
                        let u = (row + dy) * (w + 1) + col + dx;
                        borders.push(Border {
                            panel,
                            cells: [a, a + dy * w + dx],
                            vertices: [u, u + dx * (w + 1) + dy],
                            ends: [position(row + dy, col + dx), position(row + 1, col + 1)],
                        });
                    }
                }
            }
        }
        Some(Domain { cells, borders })
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Submission {
    board: Board,
    layer: Layer,
}

impl Submission {
    pub(crate) fn project(self) -> Option<Vec<Option<u16>>> {
        let layer = self.layer;
        if layer.max != 1
            || layer.allowed.is_some()
            || layer.fixed.len() != self.board.border_count()?
            || layer.fixed.iter().any(Option::is_some)
        {
            return None;
        }
        layer.project_bounded(MAX_BORDERS)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{from_value, json};

    #[test]
    fn every_wall_has_two_local_cells_and_two_incident_corners() {
        for (h, w) in [(1, 1), (1, 4), (3, 1), (2, 3), (50, 50)] {
            let d = Board {
                h,
                w,
                cells: vec![Value::Null; h * w],
                second_cells: None,
            }
            .domain()
            .unwrap();
            let n = h * (w - 1) + (h - 1) * w;
            assert_eq!(d.cells.len(), 2 * h * w);
            assert_eq!(d.borders.len(), 2 * n);
            for (slot, cell) in d.cells.iter().enumerate() {
                assert_eq!(cell.local, slot % (h * w));
                assert_eq!(cell.panel == Panel::Left, slot < h * w);
            }
            let mut pairs = std::collections::HashSet::new();
            for (slot, b) in d.borders.iter().enumerate() {
                let [a, c] = b.cells;
                let [u, v] = b.vertices;
                assert!(pairs.insert((slot < n, a, c)));
                assert_eq!(b.panel == Panel::Left, slot < n);
                assert!(a < c && c < h * w && u < v && v < (h + 1) * (w + 1));
                let p = |i| &d.cells[if slot < n { i } else { i + h * w }];
                for k in 0..2 {
                    let expected = p(a).center[k] + p(c).center[k];
                    assert!((expected - b.ends[0][k] - b.ends[1][k]).abs() < 1e-8);
                }
                for [x, _] in b.ends {
                    assert!(if slot < n {
                        x <= (48 * w) as f64
                    } else {
                        x > (48 * w) as f64
                    });
                }
            }
        }
    }

    #[test]
    fn local_cells_repeat_without_reversing_the_second_board() {
        let d = from_value::<Board>(json!({"h":2,"w":3,"cells":[null,1,0,null,"question",2],
            "secondCells":[2147483647,0,null,"question",1,3]}))
        .unwrap()
        .domain()
        .unwrap();
        assert_eq!(d.borders[0].vertices, [1, 5]);
        assert_eq!(d.borders[4].vertices, [4, 5]);
        assert_eq!(d.borders[6].vertices, [6, 7]);
        for (i, pair) in [[0, 1], [1, 2], [3, 4], [4, 5], [0, 3], [1, 4], [2, 5]]
            .into_iter()
            .enumerate()
        {
            assert_eq!(d.borders[i].cells, pair);
            assert_eq!(d.borders[i + 7].cells, pair);
            assert_eq!(d.borders[i].vertices, d.borders[i + 7].vertices);
        }
        assert!((d.cells[6].center[0] - 196.8).abs() < 1e-8);
        assert_eq!(d.cells[11].center[1], 72.0);
        for (h, w) in [(0, 1), (1, 0), (51, 1), (1, 51)] {
            assert!(
                Board {
                    h,
                    w,
                    cells: vec![Value::Null; h * w],
                    second_cells: None
                }
                .domain()
                .is_none()
            );
        }
    }

    #[test]
    fn right_clues_are_optional_and_both_answers_are_required() {
        let req = json!({"board":{"h":2,"w":2,"cells":[1,null,null,3],"secondCells":[3,null,null,1]},
            "layer":{"phase":"check","max":1,"fixed":vec![Value::Null;8],
                "values":[1,null,1,0,0,1,0,1]}});
        let run = |v| {
            from_value::<Submission>(v)
                .ok()?
                .project()
                .map(|x| json!(x))
        };
        assert_eq!(run(req.clone()), Some(json!([1, null, 1, 0, 0, 1, 0, 1])));
        for (path, val) in [
            ("/board/cells", json!([])),
            ("/board/secondCells", json!([1, 2])),
            ("/board/secondCells", Value::Null),
            ("/board/cells/1", json!(-1)),
            ("/board/secondCells/2", json!(2147483648u64)),
            ("/board/secondCells/0", json!("wall")),
            ("/board/cells/0", json!(1.5)),
            ("/layer/values/7", json!(2)),
            ("/layer/fixed/5", json!(1)),
            ("/layer/max", json!(2)),
            ("/layer/values", json!([1, 0, 1, 0])),
            ("/layer/phase", json!("unique")),
        ] {
            let mut bad = req.clone();
            *bad.pointer_mut(path).unwrap() = val;
            assert_eq!(run(bad), None, "{path}");
        }
        let mut v = req;
        v["board"].as_object_mut().unwrap().remove("secondCells");
        v["layer"]["phase"] = json!("judge");
        assert_eq!(run(v), Some(json!([1, 0, 1, 0, 0, 1, 0, 1])));
    }
}
