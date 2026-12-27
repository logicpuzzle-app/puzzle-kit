//! Pair the edges already drawn at a Firewalk cell. There is no free
//! choice of pairing when the center must stay inside the loop.
use super::{Grid, Lines};
use serde::Serialize;

#[derive(Serialize, PartialEq, Eq, Debug, Clone, Copy)]
#[serde(rename_all = "camelCase")]
pub(in crate::check) enum Bend {
    Ul,
    Ur,
    Dl,
    Dr,
    UlDr,
    UrDl,
}

impl Bend {
    pub(in crate::check::paths) fn corner(g: &Grid, i: usize, a: usize, b: usize) -> Option<Self> {
        let (r, c) = g.pos[i];
        let ((y, x), (v, u)) = (g.pos[a], g.pos[b]);
        // Incidence has already been checked. Each corner must have
        // exactly one vertical and one horizontal neighbor.
        let (row, col) = if x == c && v == r {
            (y, u)
        } else if u == c && y == r {
            (v, x)
        } else {
            return None;
        };
        Some(match (row < r, col < c) {
            (true, true) => Self::Ul,
            (true, false) => Self::Ur,
            (false, true) => Self::Dl,
            (false, false) => Self::Dr,
        })
    }

    pub(in crate::check::paths) fn joins(self, g: &Grid, i: usize, a: usize, b: usize) -> bool {
        matches!(
            (self, Self::corner(g, i, a, b)),
            (Self::UlDr, Some(Self::Ul | Self::Dr)) | (Self::UrDl, Some(Self::Ur | Self::Dl))
        )
    }
}

pub(super) fn bends(g: &Grid, p: &Lines, marks: &[bool]) -> Vec<Option<Bend>> {
    let mut result = vec![None; g.len()];
    let closed = p.active.iter().all(|&i| p.links[i].len().is_multiple_of(2));
    for row in &g.rows {
        // Sweep just above this row, starting outside. Before toggling,
        // parity gives the inside/outside state of the upper-left quadrant.
        // A turn cuts off an outside quadrant. While a path is open the
        // parity can still change, so leave double bends unresolved.
        let mut inside = false;
        for &i in row {
            let edges = &p.links[i];
            if marks[i] {
                result[i] = match edges.as_slice() {
                    &[(a, _), (b, _)] => Bend::corner(g, i, a, b),
                    [_, _, _, _] if closed => Some(if inside { Bend::UrDl } else { Bend::UlDr }),
                    _ => None,
                };
            }
            if edges.iter().any(|&(j, _)| g.pos[j].0 < g.pos[i].0) {
                inside = !inside;
            }
        }
    }
    result
}
