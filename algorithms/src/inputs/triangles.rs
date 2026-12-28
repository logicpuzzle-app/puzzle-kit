//! The four triangles of a cell are ordered clockwise, starting at its top.
//! Slots and drawing coordinates are transient. Saves use the current cell
//! reference and a named side.
use super::Layer;
use serde::{Deserialize, Serialize};
use serde_json::Value;

const SIDE: f64 = 48.;
const FACES: [(&str, [i16; 2]); 4] = [
    ("top", [0, -16]),
    ("right", [16, 0]),
    ("bottom", [0, 16]),
    ("left", [-16, 0]),
];

fn size(h: usize, w: usize) -> Option<usize> {
    if !(1..=50).contains(&h) || !(1..=50).contains(&w) {
        return None;
    }
    Some(4 * h * w)
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub(crate) struct Board {
    h: usize,
    w: usize,
    cells: Vec<Value>,
    triangle_clues: Option<Vec<Value>>,
}

#[derive(Serialize)]
pub(crate) struct Domain {
    faces: [(&'static str, [i16; 2]); 4],
    fixed: Vec<Option<u16>>,
}

impl Board {
    pub(crate) fn domain(&self) -> Option<Domain> {
        let n = size(self.h, self.w)?;
        if self.cells.len() != n / 4 || self.cells.iter().any(|c| !c.is_null()) {
            return None;
        }
        let mut fixed = vec![None; n];
        if let Some(values) = &self.triangle_clues {
            if values.len() != n {
                return None;
            }
            for (clue, slot) in values.iter().zip(&mut fixed) {
                if clue.is_null() {
                    continue;
                }
                if clue != "question" && !(1..=n as u64).contains(&clue.as_u64()?) {
                    return None;
                }
                *slot = Some(0);
            }
        }
        Some(Domain {
            faces: FACES,
            fixed,
        })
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
        let expected = self.board.domain()?.fixed;
        let layer = self.layer;
        if layer.fixed != expected || layer.max != 1 || layer.allowed.as_deref() != Some(&[1, 0]) {
            return None;
        }
        layer.project_bounded(expected.len())
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Hit {
    h: usize,
    w: usize,
    x: f64,
    y: f64,
}

impl Hit {
    pub(crate) fn slot(self) -> Option<usize> {
        let Self { h, w, x, y } = self;
        size(h, w)?;
        if !(0.0..w as f64 * SIDE).contains(&x) || !(0.0..h as f64 * SIDE).contains(&y) {
            return None;
        }
        let (col, row) = ((x / SIDE) as usize, (y / SIDE) as usize);
        let dx = x - (col as f64 + 0.5) * SIDE;
        let dy = y - (row as f64 + 0.5) * SIDE;
        // As in the installed editor, diagonal ties go to top or bottom.
        let side = if dx.abs() > dy.abs() {
            if dx > 0. { 1 } else { 3 }
        } else if dy > 0. {
            2
        } else {
            0
        };
        Some(4 * (row * w + col) + side)
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Cursor {
    h: usize,
    w: usize,
    at: usize,
    direction: super::Direction,
}

impl Cursor {
    // Select the requested side first. A second press crosses the side
    // into the neighboring cell and stops on its opposite triangle.
    pub(crate) fn navigate(self) -> Option<usize> {
        use super::Direction::*;
        let Self {
            h,
            w,
            at,
            direction,
        } = self;
        if at >= size(h, w)? {
            return None;
        }
        let cell = at / 4;
        let side = match direction {
            Up => 0,
            Right => 1,
            Down => 2,
            Left => 3,
        };
        if at % 4 != side {
            return Some(cell * 4 + side);
        }
        let other = match direction {
            Up if cell >= w => cell - w,
            Right if cell % w + 1 < w => cell + 1,
            Down if cell / w + 1 < h => cell + w,
            Left if !cell.is_multiple_of(w) => cell - 1,
            _ => return Some(at),
        };
        Some(other * 4 + (side + 2) % 4)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{from_value, json};

    #[test]
    fn reach_each_side_then_cross_only_internal_borders() {
        use super::super::Direction::*;
        let go = |at, direction| {
            Cursor {
                h: 2,
                w: 3,
                at,
                direction,
            }
            .navigate()
        };
        assert_eq!(go(0, Right), Some(1));
        assert_eq!(go(1, Right), Some(7));
        assert_eq!(go(7, Left), Some(1));
        assert_eq!(go(9, Right), Some(9));
        assert_eq!(go(15, Left), Some(15));
        assert_eq!(go(2, Down), Some(12));
        assert_eq!(go(12, Up), Some(2));
        assert_eq!(go(24, Up), None);
        assert_eq!(
            Cursor {
                h: 50,
                w: 50,
                at: 9999,
                direction: Down
            }
            .navigate(),
            Some(9998)
        );
    }

    #[test]
    fn all_centers_and_exact_boundaries() {
        for (h, w) in [(1, 1), (1, 7), (6, 3), (50, 50)] {
            for i in 0..h * w {
                for (d, (_, [dx, dy])) in FACES.iter().enumerate() {
                    let x = (i % w) as f64 * SIDE + 24. + f64::from(*dx);
                    let y = (i / w) as f64 * SIDE + 24. + f64::from(*dy);
                    assert_eq!(Hit { h, w, x, y }.slot(), Some(4 * i + d));
                }
            }
        }
        let pick = |x, y| Hit { h: 2, w: 3, x, y }.slot();
        assert_eq!(pick(24., 24.), Some(0));
        assert_eq!(pick(47., 1.), Some(0));
        assert_eq!(pick(47., 47.), Some(2));
        assert_eq!(pick(48., 24.), Some(7));
        assert_eq!(pick(24., 48.), Some(12));
        for (x, y) in [
            (-0.01, 0.),
            (0., -1.),
            (144., 1.),
            (1., 96.),
            (f64::NAN, 1.),
        ] {
            assert_eq!(pick(x, y), None);
        }
    }

    #[test]
    fn printed_triangles_stay_white() {
        let board = json!({"h":1,"w":1,"cells":[null],"triangleClues":[1,null,"question",null]});
        let input = json!({"board":board, "layer":{"fixed":[0,null,0,null],"max":1,"allowed":[1,0],"phase":"check","values":[null,1,null,null]}});
        let run = |v| from_value::<Submission>(v).unwrap().project();
        assert_eq!(
            run(input.clone()),
            Some(vec![Some(0), Some(1), Some(0), None])
        );
        for (key, val) in [
            ("/board/w", json!(0)),
            ("/board/h", json!(51)),
            ("/board/cells/0", json!(1)),
            ("/board/triangleClues", json!([])),
            ("/board/triangleClues/0", json!(0)),
            ("/board/triangleClues/0", json!(5)),
            ("/board/triangleClues/0", json!("1")),
            ("/layer/fixed/0", Value::Null),
            ("/layer/max", json!(2)),
            ("/layer/allowed", json!([0, 1])),
            ("/layer/values/0", json!(0)),
            ("/layer/values/1", json!(2)),
        ] {
            let mut v = input.clone();
            *v.pointer_mut(key).unwrap() = val;
            assert_eq!(run(v), None, "{key}");
        }
        let mut solution = input;
        solution["layer"]["phase"] = json!("unique");
        solution["layer"]["values"] = json!([0, 1, 0, 0]);
        assert_eq!(run(solution), Some(vec![None, Some(1), None, Some(0)]));
    }
}
