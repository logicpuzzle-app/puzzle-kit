//! Only provider-local slots cross this boundary. A corner clue lives on
//! a vertex, a gate and the end of a line live on a side of the frame.
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

pub(crate) mod arcs;
pub(crate) mod hex;
pub(crate) mod moves;
pub(crate) mod panels;
pub(crate) mod points;
pub(crate) mod segments;
pub(crate) mod triangles;

#[derive(Serialize)]
pub(super) struct Frame {
    pub sides: Vec<[usize; 3]>,
    pub corners: [usize; 4],
}

pub(super) fn frame([h, w]: [usize; 2]) -> Option<Frame> {
    if !(1..=50).contains(&h) || !(1..=50).contains(&w) {
        return None;
    }
    let vertex = |row: usize, col: usize| row * (w + 1) + col;
    let mut sides = Vec::with_capacity(2 * (h + w));
    // All four groups are ordered by increasing row or column.
    for col in 0..w {
        sides.push([vertex(0, col), vertex(0, col + 1), col]);
    }
    for row in 0..h {
        sides.push([vertex(row, w), vertex(row + 1, w), (row + 1) * w - 1]);
    }
    for col in 0..w {
        sides.push([vertex(h, col), vertex(h, col + 1), (h - 1) * w + col]);
    }
    for row in 0..h {
        sides.push([vertex(row, 0), vertex(row + 1, 0), row * w]);
    }
    Some(Frame {
        sides,
        corners: [0, w, vertex(h, w), vertex(h, 0)],
    })
}

#[derive(Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
enum Phase {
    Check,
    Judge,
    Unique,
    Multiple,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Layer {
    phase: Phase,
    max: u16,
    allowed: Option<Vec<u16>>,
    fixed: Vec<Option<u16>>,
    values: Vec<Option<u16>>,
}

impl Layer {
    // Player marks must not replace givens. A provider returns a full
    // solution, but only editable marks belong on the Kit answer layer.
    pub fn project(self) -> Option<Vec<Option<u16>>> {
        self.project_bounded(2 * 50 * 51)
    }

    fn project_bounded(self, limit: usize) -> Option<Vec<Option<u16>>> {
        if self.fixed.len() != self.values.len() || self.values.len() > limit {
            return None;
        }
        let subset = self.allowed.map(|values| {
            values
                .into_iter()
                .collect::<std::collections::BTreeSet<_>>()
        });
        let mut out = Vec::with_capacity(self.values.len());
        for (fixed, value) in self.fixed.into_iter().zip(self.values) {
            // A printed sum may be larger than any digit a player can enter.
            if fixed.is_none()
                && value.is_some_and(|n| {
                    n > self.max || subset.as_ref().is_some_and(|set| !set.contains(&n))
                })
            {
                return None;
            }
            let cell = match self.phase {
                Phase::Check | Phase::Judge => {
                    if fixed.is_some() && value.is_some() {
                        return None;
                    }
                    fixed
                        .or(value)
                        .or(matches!(self.phase, Phase::Judge).then_some(0))
                }
                Phase::Unique | Phase::Multiple => {
                    if value.is_none() && matches!(self.phase, Phase::Unique) {
                        return None;
                    }
                    if fixed.is_some() {
                        if value.is_some() && fixed != value {
                            return None;
                        }
                        None
                    } else {
                        value
                    }
                }
            };
            out.push(cell);
        }
        Some(out)
    }
}

/// Exact cell and internal-edge domains for the paired provider contract.
/// Resolve both sets or neither, including a provider's partial answer.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct ShadeLine {
    h: usize,
    w: usize,
    shade: Layer,
    line: Layer,
}

#[derive(Serialize)]
pub(super) struct Projected {
    shade: Vec<Option<u16>>,
    line: Vec<Option<u16>>,
}

/// A border connects vertices of the same internal edge where a cell path
/// would join cell centers. Keep their wire types distinct even on 1×N boards.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct ShadeBorder {
    h: usize,
    w: usize,
    shade: Layer,
    border: Layer,
}

#[derive(Serialize)]
pub(super) struct ProjectedBorders {
    shade: Vec<Option<u16>>,
    border: Vec<Option<u16>>,
}

fn project_cells_and_edges(
    h: usize,
    w: usize,
    cells: Layer,
    edges: Layer,
    max_code: u16,
) -> Option<[Vec<Option<u16>>; 2]> {
    if !(1..=50).contains(&h)
        || !(1..=50).contains(&w)
        || cells.phase != edges.phase
        || cells.values.len() != h * w
        || edges.values.len() != h * (w - 1) + w * (h - 1)
    {
        return None;
    }
    for layer in [&cells, &edges] {
        if !(1..=max_code).contains(&layer.max)
            || layer.fixed.iter().flatten().any(|n| *n > layer.max)
        {
            return None;
        }
    }
    Some([cells.project()?, edges.project()?])
}

impl ShadeLine {
    pub fn project(self) -> Option<Projected> {
        let Self { h, w, shade, line } = self;
        let [shade, line] = project_cells_and_edges(h, w, shade, line, 2)?;
        Some(Projected { shade, line })
    }
}

impl ShadeBorder {
    pub fn project(self) -> Option<ProjectedBorders> {
        let Self {
            h,
            w,
            shade,
            border,
        } = self;
        let [shade, border] = project_cells_and_edges(h, w, shade, border, 1)?;
        Some(ProjectedBorders { shade, border })
    }
}

/// These two independently editable layers refer to the same cell lattice.
/// A shade zero means white. A value zero means the cell has no number.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct ShadeValue {
    h: usize,
    w: usize,
    shade: Layer,
    value: Layer,
}

#[derive(Serialize)]
pub(super) struct ProjectedCells {
    shade: Vec<Option<u16>>,
    value: Vec<Option<u16>>,
}

impl ShadeValue {
    pub fn project(self) -> Option<ProjectedCells> {
        let Self { h, w, shade, value } = self;
        if !(1..=50).contains(&h)
            || !(1..=50).contains(&w)
            || shade.phase != value.phase
            || shade.max != 1
        {
            return None;
        }
        for layer in [&shade, &value] {
            if layer.values.len() != h * w
                || layer.fixed.len() != h * w
                || layer.allowed.is_some()
                || layer.fixed.iter().flatten().any(|n| *n > layer.max)
            {
                return None;
            }
        }
        // Reject contradictory givens and provider facts. Keep even incorrect
        // player marks visible and pass them to the provider for feedback.
        let consistent = |s: Option<u16>, n: Option<u16>| !matches!((s, n), (Some(a), Some(b)) if (a == 1) != (b == 0));
        let solution = matches!(shade.phase, Phase::Unique | Phase::Multiple);
        for i in 0..h * w {
            let (s, n) = (shade.fixed[i], value.fixed[i]);
            if !consistent(s, n)
                || solution && !consistent(s.or(shade.values[i]), n.or(value.values[i]))
            {
                return None;
            }
        }
        Some(ProjectedCells {
            shade: shade.project()?,
            value: value.project()?,
        })
    }
}

/// A path joins cell centers and a wall joins vertices. Both can refer to
/// the same physical edge, but their facts and explicit zeroes are independent.
#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq, PartialOrd, Ord)]
#[serde(rename_all = "camelCase")]
pub(super) enum Channel {
    Value,
    Line,
    Border,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct MixedEdges {
    h: usize,
    w: usize,
    layers: BTreeMap<Channel, Layer>,
}

impl MixedEdges {
    pub fn project(self) -> Option<BTreeMap<Channel, Vec<Option<u16>>>> {
        let Self { h, w, layers } = self;
        if !(1..=50).contains(&h) || !(1..=50).contains(&w) || layers.len() < 2 {
            return None;
        }
        let phase = &layers.values().next()?.phase;
        let edges = h * (w - 1) + w * (h - 1);
        for (kind, layer) in &layers {
            let count = if *kind == Channel::Value {
                if layer.max == 0
                    || layer.allowed.as_ref().is_some_and(|allowed| {
                        !allowed.contains(&0) || allowed.iter().any(|&v| v > layer.max)
                    })
                {
                    return None;
                }
                h * w
            } else {
                if layer.max != 1 || layer.allowed.is_some() {
                    return None;
                }
                edges
            };
            if &layer.phase != phase
                || layer.values.len() != count
                || layer.fixed.len() != count
                || layer.fixed.iter().flatten().any(|v| {
                    *v > layer.max
                        || layer
                            .allowed
                            .as_ref()
                            .is_some_and(|allowed| !allowed.contains(v))
                })
            {
                return None;
            }
        }
        layers
            .into_iter()
            .map(|(name, layer)| Some((name, layer.project()?)))
            .collect()
    }
}

#[derive(Deserialize)]
pub(super) enum Direction {
    Left,
    Right,
    Up,
    Down,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Cursor {
    points: Vec<[f64; 2]>,
    at: usize,
    direction: Direction,
}

impl Cursor {
    /// Prefer the next position on the same axis. The two edge families and
    /// outside corners need not form a rectangular array. Ties use screen
    /// order so the choice does not depend on topology iteration order.
    pub fn navigate(self) -> Option<usize> {
        use Direction::*;
        if self.points.len() > panels::MAX_BORDERS
            || self
                .points
                .iter()
                .flatten()
                .any(|v| !v.is_finite() || v.abs() > 1e6)
        {
            return None;
        }
        let [x, y] = *self.points.get(self.at)?;
        let mut best = (f64::INFINITY, y, x);
        let mut position = self.at;
        for (i, [u, v]) in self.points.into_iter().enumerate() {
            let (along, across) = match self.direction {
                Left => (x - u, (y - v).abs()),
                Right => (u - x, (y - v).abs()),
                Up => (y - v, (x - u).abs()),
                Down => (v - y, (x - u).abs()),
            };
            let rank = (along + 2.0 * across, v, u);
            if along > 0.0 && along >= across && rank < best {
                position = i;
                best = rank;
            }
        }
        Some(position)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn mixed_edges() -> MixedEdges {
        let cells = Layer {
            phase: Phase::Check,
            max: 4,
            allowed: Some(vec![0, 1, 2, 3, 4]),
            fixed: vec![Some(2), None, None],
            values: vec![None, Some(0), None],
        };
        let edge = |fixed, value| Layer {
            phase: Phase::Check,
            max: 1,
            allowed: None,
            fixed: vec![Some(fixed), None],
            values: vec![None, value],
        };
        MixedEdges {
            h: 1,
            w: 3,
            layers: BTreeMap::from([
                (Channel::Line, edge(0, Some(1))),
                (Channel::Border, edge(1, None)),
                (Channel::Value, cells),
            ]),
        }
    }

    #[test]
    fn two_and_three_channels_keep_same_edge_marks_and_givens_distinct() {
        use Channel::*;
        let output = mixed_edges().project().unwrap();
        assert_eq!(output[&Line], [Some(0), Some(1)]);
        assert_eq!(output[&Border], [Some(1), None]);
        assert_eq!(output[&Value], [Some(2), Some(0), None]);
        for absent in [Value, Line, Border] {
            let mut pair = mixed_edges();
            pair.layers.remove(&absent);
            for layer in pair.layers.values_mut() {
                layer.phase = Phase::Judge;
            }
            let marks = pair.project().unwrap();
            assert_eq!(marks.len(), 2);
            for (name, values) in marks {
                assert_ne!(name, absent);
                let mut expected = output[&name].clone();
                expected.iter_mut().for_each(|v| *v = v.or(Some(0)));
                assert_eq!(values, expected);
            }
        }
    }

    #[test]
    fn mixed_edges_reject_a_bad_component_atomically() {
        use Channel::*;
        for kind in [Line, Border, Value] {
            let mut p = mixed_edges();
            p.layers.get_mut(&kind).unwrap().values[0] = Some(0);
            assert!(p.project().is_none());
            let mut p = mixed_edges();
            p.layers.get_mut(&kind).unwrap().fixed.pop();
            assert!(p.project().is_none());
            let mut p = mixed_edges();
            p.layers.get_mut(&kind).unwrap().phase = Phase::Judge;
            assert!(p.project().is_none());
        }
        let mut p = mixed_edges();
        p.layers.get_mut(&Value).unwrap().allowed = Some(vec![0, 1, 4]);
        assert!(p.project().is_none());
        let mut p = mixed_edges();
        p.layers.get_mut(&Line).unwrap().max = 2;
        assert!(p.project().is_none());
        let mut p = mixed_edges();
        p.layers.retain(|k, _| *k == Value);
        assert!(p.project().is_none());
    }

    #[test]
    fn mixed_edges_restore_known_facts_and_omit_fixed_marks() {
        use Channel::*;
        let mut p = mixed_edges();
        for layer in p.layers.values_mut() {
            layer.phase = Phase::Multiple;
            layer.values[0] = layer.fixed[0];
        }
        let marks = p.project().unwrap();
        assert_eq!(marks[&Value], [None, Some(0), None]);
        assert_eq!(marks[&Line], [None, Some(1)]);
        assert_eq!(marks[&Border], [None, None]);
        let mut p = mixed_edges();
        for layer in p.layers.values_mut() {
            layer.phase = Phase::Unique;
            layer.values[0] = layer.fixed[0];
            layer.values.last_mut().unwrap().get_or_insert(0);
        }
        assert_eq!(p.project().unwrap()[&Border], [None, Some(0)]);
    }

    fn marked_cells() -> ShadeValue {
        ShadeValue {
            h: 1,
            w: 3,
            shade: Layer {
                phase: Phase::Check,
                max: 1,
                fixed: vec![Some(0), None, None],
                values: vec![None, Some(1), None],
                allowed: None,
            },
            value: Layer {
                phase: Phase::Check,
                max: 13,
                fixed: vec![Some(13), None, None],
                values: vec![None, Some(0), None],
                allowed: None,
            },
        }
    }

    #[test]
    fn two_cell_layers_keep_unknowns_zeros_and_incorrect_attempts() {
        let out = marked_cells().project().unwrap();
        assert_eq!(out.shade, [Some(0), Some(1), None]);
        assert_eq!(out.value, [Some(13), Some(0), None]);
        let mut attempt = marked_cells();
        attempt.shade.phase = Phase::Judge;
        attempt.value.phase = Phase::Judge;
        attempt.value.values[1] = Some(12);
        let result = attempt.project().unwrap();
        assert_eq!(result.value, [Some(13), Some(12), Some(0)]);
        assert_eq!(result.shade, [Some(0), Some(1), Some(0)]);
    }

    #[test]
    fn two_cell_layers_reject_bad_pairs_together() {
        let invalid: &[fn(&mut ShadeValue)] = &[
            |p| p.h = 0,
            |p| p.w = 51,
            |p| p.shade.phase = Phase::Judge,
            |p| p.shade.max = 2,
            |p| p.value.fixed.clear(),
            |p| p.shade.values.clear(),
            |p| p.value.max = 12,
            |p| p.value.values[1] = Some(14),
            |p| p.shade.values[0] = Some(0),
            |p| p.value.values[0] = Some(13),
            |p| p.value.fixed[0] = Some(0),
            |p| p.value.allowed = Some(vec![0, 1]),
        ];
        for change in invalid {
            let mut input = marked_cells();
            change(&mut input);
            assert!(input.project().is_none());
        }
    }

    #[test]
    fn two_cell_layers_validate_provider_facts_and_omit_givens() {
        let result = || {
            let mut p = marked_cells();
            p.shade.phase = Phase::Multiple;
            p.value.phase = Phase::Multiple;
            p.shade.values = vec![Some(0), None, Some(0)];
            p.value.values = vec![Some(13), Some(0), None];
            p
        };
        let known = result().project().unwrap();
        assert_eq!(known.shade, [None, None, Some(0)]);
        assert_eq!(known.value, [None, Some(0), None]);
        let mut input = result();
        input.value.values[2] = Some(0);
        assert!(input.project().is_none());
        let mut input = result();
        input.value.phase = Phase::Unique;
        input.shade.phase = Phase::Unique;
        assert!(input.project().is_none());
        let mut input = result();
        input.value.phase = Phase::Unique;
        input.shade.phase = Phase::Unique;
        input.shade.values[1] = Some(1);
        input.value.values[2] = Some(12);
        assert_eq!(input.project().unwrap().value, [None, Some(0), Some(12)]);
    }

    #[test]
    fn focus_across_alternating_edges() {
        let step = |at, direction| {
            Cursor {
                points: vec![[0., 0.], [1., 1.], [1., -1.], [2., 0.]],
                at,
                direction,
            }
            .navigate()
        };
        assert_eq!(step(0, Direction::Right), Some(3));
        assert_eq!(step(0, Direction::Left), Some(0));
        assert_eq!(step(3, Direction::Up), Some(2));
        assert_eq!(step(3, Direction::Down), Some(1));
        assert_eq!(step(4, Direction::Down), None);
    }
    #[test]
    fn paired_givens_and_zero_marks_are_independent() {
        let pair = || ShadeLine {
            h: 1,
            w: 2,
            shade: Layer {
                phase: Phase::Check,
                max: 1,
                allowed: None,
                fixed: vec![Some(1), None],
                values: vec![None, Some(0)],
            },
            line: Layer {
                phase: Phase::Check,
                max: 2,
                allowed: None,
                fixed: vec![None],
                values: vec![Some(2)],
            },
        };
        let out = pair().project().unwrap();
        assert_eq!(out.shade, [Some(1), Some(0)]);
        assert_eq!(out.line, [Some(2)]);
        let mut bad = pair();
        bad.line.fixed[0] = Some(0);
        assert!(bad.project().is_none());
        let mut bad = pair();
        bad.shade.fixed[0] = Some(2);
        assert!(bad.project().is_none());
        let mut bad = pair();
        bad.line.phase = Phase::Judge;
        assert!(bad.project().is_none());
        let mut bad = pair();
        bad.h = 0;
        assert!(bad.project().is_none());
        let mut bad = pair();
        bad.line.values.clear();
        bad.line.fixed.clear();
        assert!(bad.project().is_none());
    }
    fn shade_border() -> ShadeBorder {
        ShadeBorder {
            h: 2,
            w: 3,
            shade: Layer {
                phase: Phase::Check,
                max: 1,
                allowed: Some(vec![1, 0]),
                fixed: vec![None, Some(0), None, Some(1), None, None],
                values: vec![Some(0), None, None, None, Some(1), None],
            },
            border: Layer {
                phase: Phase::Check,
                max: 1,
                allowed: None,
                fixed: vec![Some(0), None, None, None, None, Some(1), None],
                values: vec![None, Some(0), None, Some(1), None, None, None],
            },
        }
    }

    #[test]
    fn shade_border_keeps_fixed_edges_and_white_cells_out_of_the_editable_answer() {
        let partial = shade_border().project().unwrap();
        assert_eq!(
            partial.shade,
            [Some(0), Some(0), None, Some(1), Some(1), None]
        );
        assert_eq!(
            partial.border,
            [Some(0), Some(0), None, Some(1), None, Some(1), None]
        );
        let mut p = shade_border();
        p.shade.phase = Phase::Judge;
        p.border.phase = Phase::Judge;
        let submitted = p.project().unwrap();
        assert_eq!(submitted.shade, [0, 0, 0, 1, 1, 0].map(Some));
        assert_eq!(submitted.border, [0, 0, 0, 1, 0, 1, 0].map(Some));
        let mut solved = shade_border();
        solved.shade.phase = Phase::Unique;
        solved.border.phase = Phase::Unique;
        solved.shade.values = submitted.shade;
        solved.border.values = submitted.border;
        let out = solved.project().unwrap();
        assert_eq!(out.shade, [Some(0), None, Some(0), None, Some(1), Some(0)]);
        assert_eq!(
            out.border,
            [None, Some(0), Some(0), Some(1), Some(0), None, Some(0)]
        );
    }

    #[test]
    fn shade_border_rejects_either_bad_layer_before_applying_any_marks() {
        let mut bad = shade_border();
        bad.border.phase = Phase::Judge;
        assert!(bad.project().is_none());
        let mut bad = shade_border();
        bad.border.max = 2;
        assert!(bad.project().is_none());
        let mut bad = shade_border();
        bad.shade.max = 2;
        assert!(bad.project().is_none());
        let mut bad = shade_border();
        bad.border.values[0] = Some(0);
        assert!(bad.project().is_none());
        let mut bad = shade_border();
        bad.shade.values[1] = Some(0);
        assert!(bad.project().is_none());
        let mut bad = shade_border();
        bad.border.values.pop();
        bad.border.fixed.pop();
        assert!(bad.project().is_none());
        let mut bad = shade_border();
        bad.border.fixed[4] = Some(2);
        assert!(bad.project().is_none());
        let mut bad = shade_border();
        bad.shade.phase = Phase::Multiple;
        bad.border.phase = Phase::Multiple;
        bad.border.values[5] = Some(0);
        assert!(bad.project().is_none());
    }

    #[test]
    fn perimeter_order_and_limits() {
        let layout = frame([2, 3]).unwrap();
        assert_eq!(layout.corners, [0, 3, 11, 8]);
        assert_eq!(layout.sides[0], [0, 1, 0]);
        assert_eq!(layout.sides[4], [7, 11, 5]);
        assert_eq!(layout.sides[5], [8, 9, 3]);
        assert_eq!(layout.sides[9], [4, 8, 3]);
        assert_eq!(frame([1, 1]).unwrap().sides.len(), 4);
        assert!(frame([0, 1]).is_none());
        assert!(frame([51, 1]).is_none());
    }
    #[test]
    fn sparse_choices_reject_holes_in_answers_and_solutions() {
        let project = |phase, value| {
            Layer {
                phase,
                max: 26,
                allowed: Some(vec![0, 2, 26]),
                fixed: vec![None],
                values: vec![Some(value)],
            }
            .project()
        };
        assert_eq!(project(Phase::Check, 2).unwrap(), [Some(2)]);
        assert_eq!(project(Phase::Check, 0).unwrap(), [Some(0)]);
        assert!(project(Phase::Judge, 1).is_none());
        assert!(project(Phase::Multiple, 9).is_none());
        assert!(project(Phase::Unique, 27).is_none());
    }

    #[test]
    fn keep_unknowns_separate_from_explicit_zero_and_givens() {
        let project = |phase, first, last| {
            Layer {
                phase,
                max: 1,
                allowed: None,
                fixed: vec![Some(1), None, None],
                values: vec![first, Some(0), last],
            }
            .project()
        };
        assert_eq!(
            project(Phase::Check, None, None).unwrap(),
            [Some(1), Some(0), None]
        );
        assert_eq!(
            project(Phase::Judge, None, None).unwrap(),
            [Some(1), Some(0), Some(0)]
        );
        assert_eq!(
            project(Phase::Unique, Some(1), Some(0)).unwrap(),
            [None, Some(0), Some(0)]
        );
        assert_eq!(
            project(Phase::Multiple, Some(1), None).unwrap(),
            [None, Some(0), None]
        );
        let sum = Layer {
            phase: Phase::Unique,
            max: 9,
            allowed: None,
            fixed: vec![Some(15)],
            values: vec![Some(15)],
        };
        assert_eq!(sum.project().unwrap(), [None]);
        assert!(project(Phase::Check, Some(1), None).is_none());
        assert!(project(Phase::Judge, None, Some(2)).is_none());
        assert!(project(Phase::Unique, Some(1), None).is_none());
        assert!(project(Phase::Multiple, Some(0), None).is_none());
    }
}
