//! Cell-to-cell and vertex-to-vertex strokes for installed move sets. A pair addresses the
//! provider's row-major projection only. It is not a physical grid edge.
use super::Layer;
use serde::Deserialize;

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Pattern {
    Octo,
    OctoVertex,
    Knight,
    JumpRope,
    TwoThree,
}

#[derive(Clone, Copy, Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Moves {
    h: usize,
    w: usize,
    pattern: Pattern,
}

impl Moves {
    pub(super) fn knight_vertices(h: usize, w: usize) -> Option<Vec<[usize; 2]>> {
        let grid = Self {
            h: h.checked_add(1)?,
            w: w.checked_add(1)?,
            pattern: Pattern::Knight,
        };
        Some(grid.with_limit(51)?.collect())
    }

    fn segments(self) -> Option<Box<dyn Iterator<Item = [usize; 2]>>> {
        self.with_limit(50)
    }

    fn with_limit(self, limit: usize) -> Option<Box<dyn Iterator<Item = [usize; 2]>>> {
        let Self { h, w, pattern } = self;
        if !(1..=limit).contains(&h) || !(1..=limit).contains(&w) {
            return None;
        }
        // The vertex grid includes the full frame. The provider lists all
        // horizontal strokes, then all vertical strokes, then both diagonals
        // per cell. They cannot be reconstructed from one midpoint alone.
        if matches!(pattern, Pattern::OctoVertex) {
            let width = w + 1;
            let across = (0..=h).flat_map(move |y| {
                (0..w).map(move |x| {
                    let left = y * width + x;
                    [left, left + 1]
                })
            });
            let down = (0..h * width).map(move |top| [top, top + width]);
            let diagonal = (0..h * w).flat_map(move |slot| {
                let nw = slot / w * width + slot % w;
                [[nw, nw + width + 1], [nw + 1, nw + width]]
            });
            return Some(Box::new(across.chain(down).chain(diagonal)));
        }
        // Each (dx, dy) goes to a later cell. Order by row, then by
        // column within a row, including destinations left of the origin.
        let offsets: &[(isize, usize)] = match pattern {
            Pattern::OctoVertex => return None,
            Pattern::Octo => &[(1, 0), (-1, 1), (0, 1), (1, 1)],
            Pattern::Knight => &[(-2, 1), (2, 1), (-1, 2), (1, 2)],
            Pattern::JumpRope => &[(2, 0), (-2, 1), (2, 1), (-1, 2), (0, 2), (1, 2)],
            Pattern::TwoThree => &[(3, 0), (-2, 2), (2, 2), (0, 3)],
        };
        Some(Box::new((0..h * w).flat_map(move |start| {
            offsets.iter().filter_map(move |&(dx, dy)| {
                let x = (start % w).checked_add_signed(dx)?;
                let y = start / w + dy;
                (x < w && y < h).then_some([start, y * w + x])
            })
        })))
    }

    pub(crate) fn pairs(self) -> Option<Vec<[usize; 2]>> {
        Some(self.segments()?.collect())
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct MoveLayer {
    layout: Moves,
    layer: Layer,
}

impl MoveLayer {
    pub(crate) fn project(self) -> Option<Vec<Option<u16>>> {
        let count = self.layout.segments()?.count();
        let layer = self.layer;
        if layer.values.len() != count
            || !(1..=2).contains(&layer.max)
            || (matches!(self.layout.pattern, Pattern::OctoVertex) && layer.max != 1)
            || layer.fixed.iter().flatten().any(|v| *v > layer.max)
        {
            return None;
        }
        layer.project_bounded(count)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::inputs::Phase;

    #[test]
    fn rectangular_moves_match_the_geometric_definition_in_provider_order() {
        for h in 1..=8 {
            for w in 1..=8 {
                for pattern in [
                    Pattern::Octo,
                    Pattern::Knight,
                    Pattern::JumpRope,
                    Pattern::TwoThree,
                ] {
                    let mut expected = Vec::new();
                    for a in 0usize..h * w {
                        for b in (a + 1)..h * w {
                            let dx = (b % w).abs_diff(a % w);
                            let dy = b / w - a / w;
                            let knight = dx * dy == 2;
                            let valid = match pattern {
                                Pattern::OctoVertex => unreachable!(),
                                Pattern::Octo => dx.max(dy) == 1,
                                Pattern::Knight => knight,
                                Pattern::JumpRope => knight || (dx * dy == 0 && dx + dy == 2),
                                Pattern::TwoThree => {
                                    (dx == 2 && dy == 2) || (dx * dy == 0 && dx + dy == 3)
                                }
                            };
                            if valid {
                                expected.push([a, b]);
                            }
                        }
                    }
                    assert_eq!(Moves { h, w, pattern }.pairs().unwrap(), expected);
                }
            }
        }
    }

    #[test]
    fn vertex_strokes_use_the_frame_followed_by_two_diagonals_per_cell() {
        let layout = Moves {
            h: 1,
            w: 2,
            pattern: Pattern::OctoVertex,
        };
        assert_eq!(
            layout.pairs().unwrap(),
            [
                [0, 1],
                [1, 2],
                [3, 4],
                [4, 5],
                [0, 3],
                [1, 4],
                [2, 5],
                [0, 4],
                [1, 3],
                [1, 5],
                [2, 4]
            ]
        );
        for h in [1, 2, 3, 8, 50] {
            for w in [1, 2, 3, 9, 50] {
                let strokes = Moves { h, w, ..layout }.pairs().unwrap();
                let count = 4 * w * h + w + h;
                assert_eq!(strokes.len(), count);
                let unique: std::collections::HashSet<_> = strokes.iter().collect();
                assert_eq!(unique.len(), count);
                let stride = w + 1;
                for [a, b] in strokes {
                    assert!(a < b && b < stride * (h + 1));
                    assert!(
                        (b % stride)
                            .abs_diff(a % stride)
                            .max(b / stride - a / stride)
                            == 1
                    );
                }
            }
        }
    }

    #[test]
    fn vertex_project_keeps_fixed_frame_lines_separate_from_answer_marks() {
        let layout = Moves {
            h: 1,
            w: 1,
            pattern: Pattern::OctoVertex,
        };
        let project = |max, strokes: Vec<Option<u16>>, phase| {
            MoveLayer {
                layout,
                layer: Layer {
                    fixed: vec![Some(1), None, None, None, None, None],
                    values: strokes,
                    max,
                    phase,
                    allowed: None,
                },
            }
            .project()
        };
        let input = vec![None, None, None, None, Some(0), Some(1)];
        assert_eq!(
            project(1, input.clone(), Phase::Check).unwrap(),
            [Some(1), None, None, None, Some(0), Some(1)]
        );
        assert_eq!(
            project(1, input.clone(), Phase::Judge).unwrap(),
            [Some(1), Some(0), Some(0), Some(0), Some(0), Some(1)]
        );
        assert!(project(2, input, Phase::Check).is_none());
        assert!(project(1, vec![Some(1); 6], Phase::Check).is_none());
        assert!(project(1, vec![None; 4], Phase::Judge).is_none());
    }

    #[test]
    fn both_diagonals_and_long_moves_have_distinct_slots() {
        let layout = Moves {
            h: 2,
            w: 2,
            pattern: Pattern::Octo,
        };
        assert_eq!(
            layout.pairs().unwrap(),
            [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]]
        );
        assert!(
            Moves {
                pattern: Pattern::Knight,
                ..layout
            }
            .pairs()
            .unwrap()
            .is_empty()
        );
        assert!(Moves { h: 0, ..layout }.pairs().is_none());
        assert!(Moves { w: 51, ..layout }.pairs().is_none());
    }

    #[test]
    fn projections_obey_move_count_and_givens_even_above_regular_edge_limits() {
        let layout = Moves {
            h: 50,
            w: 50,
            pattern: Pattern::JumpRope,
        };
        let count = layout.segments().unwrap().count();
        assert_eq!(count, 4 * 49 * 48 + 2 * 50 * 48);
        let make = |phase| MoveLayer {
            layout,
            layer: Layer {
                phase,
                max: 2,
                fixed: vec![None; count],
                values: vec![None; count],
                allowed: None,
            },
        };
        let mut judge = make(Phase::Judge);
        judge.layer.fixed[0] = Some(1);
        judge.layer.values[1] = Some(2);
        assert_eq!(judge.project().unwrap()[..3], [Some(1), Some(2), Some(0)]);
        let mut wrong = make(Phase::Check);
        wrong.layer.fixed[0] = Some(0);
        wrong.layer.values[0] = Some(1);
        assert!(wrong.project().is_none());
        let mut short = make(Phase::Multiple);
        short.layer.fixed.pop();
        short.layer.values.pop();
        assert!(short.project().is_none());
        assert!(make(Phase::Unique).project().is_none());
        let mut full = make(Phase::Unique);
        full.layer.values.fill(Some(1));
        full.layer.fixed[0] = Some(1);
        assert_eq!(full.project().unwrap()[..2], [None, Some(1)]);
    }
}
