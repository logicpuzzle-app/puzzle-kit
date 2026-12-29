//! Each white cell owns one inward arc. Sharing its endpoints with a
//! neighboring arc does not turn the two strokes into one board edge.
use super::Layer;
use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Board {
    h: usize,
    w: usize,
    cells: Vec<Value>,
}

#[derive(Serialize)]
pub(crate) struct Domain {
    centers: Vec<[usize; 2]>,
    fixed: Vec<Option<u16>>,
}

impl Board {
    pub(crate) fn domain(&self) -> Option<Domain> {
        let (h, w) = (self.h, self.w);
        if !(1..=50).contains(&h) || !(1..=50).contains(&w) || self.cells.len() != h * w {
            return None;
        }
        let mut fixed = Vec::with_capacity(h * w);
        let mut centers = Vec::with_capacity(h * w);
        for (i, c) in self.cells.iter().enumerate() {
            fixed.push(if c.is_null() {
                None
            } else if c == "wall" {
                Some(0)
            } else {
                return None;
            });
            centers.push([48 * (i % w) + 24, 48 * (i / w) + 24]);
        }
        Some(Domain { centers, fixed })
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
        let fixed = self.board.domain()?.fixed;
        let layer = self.layer;
        // The four choices start at the top and go clockwise. A wall
        // supplies zero. Clearing a player's white cell leaves it unknown.
        if layer.max != 4 || layer.allowed.as_deref() != Some(&[1, 2, 3, 4]) || layer.fixed != fixed
        {
            return None;
        }
        layer.project_bounded(fixed.len())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{from_value, json};

    #[test]
    fn corners_and_walls_on_rectangular_boards() {
        for (h, w) in [(1, 1), (1, 8), (7, 1), (2, 5), (50, 50)] {
            let mut cells = vec![Value::Null; h * w];
            cells[h * w - 1] = json!("wall");
            let domain = Board { h, w, cells }.domain().unwrap();
            assert_eq!(domain.centers[0], [24, 24]);
            assert_eq!(domain.centers[h * w - 1], [48 * w - 24, 48 * h - 24]);
            assert_eq!(domain.fixed[h * w - 1], Some(0));
            assert_eq!(domain.fixed.iter().flatten().count(), 1);
        }
        for (h, w) in [(0, 1), (1, 0), (51, 1), (1, 51)] {
            assert!(
                Board {
                    h,
                    w,
                    cells: vec![Value::Null; h * w]
                }
                .domain()
                .is_none()
            );
        }
    }

    #[test]
    fn direction_is_owned_by_a_cell_and_zero_is_reserved() {
        let req = json!({"board":{"h":2,"w":3,"cells":[null,null,null,"wall",null,null]},
          "layer":{"phase":"check","max":4,"allowed":[1,2,3,4],
            "values":[2,4,1,null,3,null],"fixed":[null,null,null,0,null,null]}});
        let run = |v| {
            from_value::<Submission>(v)
                .unwrap()
                .project()
                .map(|x| json!(x))
        };
        assert_eq!(run(req.clone()), Some(json!([2, 4, 1, 0, 3, null])));
        for (key, val) in [
            ("/layer/max", json!(5)),
            ("/layer/allowed", json!([0, 1, 2, 3, 4])),
            ("/board/cells/3", json!("black")),
            ("/board/cells/0", json!(0)),
            ("/board/w", json!(4)),
            ("/layer/values/3", json!(0)),
            ("/layer/values/0", json!(0)),
            ("/layer/values/1", json!(5)),
            ("/layer/fixed/3", Value::Null),
            ("/layer/values", json!([])),
        ] {
            let mut wrong = req.clone();
            *wrong.pointer_mut(key).unwrap() = val;
            assert_eq!(run(wrong), None, "{key}");
        }
        let mut input = req;
        input["layer"]["phase"] = json!("judge");
        assert_eq!(run(input.clone()), Some(json!([2, 4, 1, 0, 3, 0])));
        input["layer"]["phase"] = json!("unique");
        input["layer"]["values"] = json!([2, 4, 1, 0, 3, 1]);
        assert_eq!(run(input.clone()), Some(json!([2, 4, 1, null, 3, 1])));
        input["layer"]["values"][5] = json!(0);
        assert_eq!(run(input), None);
    }
}
