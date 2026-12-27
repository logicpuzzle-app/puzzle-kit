use super::{Deserialize, Directions};
use std::collections::BTreeSet;

type Point = [f64; 2];

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Segment {
    points: Vec<Point>,
    from: usize,
    to: usize,
}

impl Segment {
    /// Project live positions onto the segment in the direction of the
    /// stroke. Reject ties: collection order cannot resolve an ambiguity.
    pub(crate) fn positions(&self) -> Option<Vec<usize>> {
        let [x, y] = *self.points.get(self.from)?;
        let [u, v] = *self.points.get(self.to)?;
        let (dx, dy) = (u - x, v - y);
        let length2 = dx * dx + dy * dy;
        if !length2.is_finite() || length2 < 1e-12 {
            return None;
        }
        let length = length2.sqrt();
        let mut on_line = Vec::new();
        for (i, &[a, b]) in self.points.iter().enumerate() {
            let t = ((a - x) * dx + (b - y) * dy) / length2;
            let offset = ((a - x) * dy - (b - y) * dx).abs() / length;
            if !t.is_finite() || !offset.is_finite() {
                return None;
            }
            if (-1e-8..=1.0 + 1e-8).contains(&t) && offset < 1e-6 {
                on_line.push((t, i));
            }
        }
        on_line.sort_unstable_by(|a, b| a.0.total_cmp(&b.0));
        if on_line.first()?.1 != self.from
            || on_line.last()?.1 != self.to
            || on_line.windows(2).any(|pair| pair[1].0 - pair[0].0 < 1e-8)
        {
            return None;
        }
        Some(on_line.into_iter().skip(1).map(|(_, i)| i).collect())
    }
}

// Slot numbers are scoped by kind. Only the requested points and their
// immediate incidence lists are needed to check a drag.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
enum Node {
    Cell {
        slot: usize,
        neighbors: Vec<usize>,
        vertices: Vec<usize>,
        edges: Vec<usize>,
    },
    Vertex {
        slot: usize,
        neighbors: Vec<usize>,
        cells: Vec<usize>,
        edges: Vec<usize>,
    },
    Edge {
        slot: usize,
        cells: Vec<usize>,
        vertices: [usize; 2],
        ends: [Point; 2],
    },
}

fn intersects(a: &[usize], b: &[usize]) -> bool {
    a.iter().any(|i| b.contains(i))
}

fn unique(values: &[usize]) -> bool {
    let mut seen = BTreeSet::new();
    values.iter().all(|i| seen.insert(*i))
}

fn unit_direction([[x, y], [u, v]]: [Point; 2]) -> Option<Point> {
    let (dx, dy) = (u - x, v - y);
    let len = dx.hypot(dy);
    (len.is_finite() && len > 0.0).then(|| [dx / len, dy / len])
}

impl Node {
    fn valid(&self) -> bool {
        match self {
            Self::Cell {
                neighbors,
                vertices,
                edges,
                slot,
            } => {
                !neighbors.contains(slot) && unique(neighbors) && unique(vertices) && unique(edges)
            }
            Self::Vertex {
                neighbors,
                cells,
                edges,
                slot,
            } => !neighbors.contains(slot) && unique(neighbors) && unique(cells) && unique(edges),
            Self::Edge {
                cells,
                vertices,
                ends,
                ..
            } => unique(cells) && vertices[0] != vertices[1] && unit_direction(*ends).is_some(),
        }
    }

    fn joins(&self, other: &Self, dirs: Directions) -> bool {
        use Node::*;
        let Directions {
            orthogonal,
            diagonal,
            half,
        } = dirs;
        match (self, other) {
            (
                Cell {
                    slot: a,
                    neighbors: p,
                    vertices: x,
                    ..
                },
                Cell {
                    slot: b,
                    neighbors: q,
                    vertices: y,
                    ..
                },
            )
            | (
                Vertex {
                    slot: a,
                    neighbors: p,
                    cells: x,
                    ..
                },
                Vertex {
                    slot: b,
                    neighbors: q,
                    cells: y,
                    ..
                },
            ) => {
                if a == b || p.contains(b) != q.contains(a) {
                    return false;
                }
                if p.contains(b) {
                    orthogonal
                } else {
                    diagonal && intersects(x, y)
                }
            }
            (
                Edge {
                    slot: a,
                    vertices: p,
                    cells: x,
                    ends: first,
                },
                Edge {
                    slot: b,
                    vertices: q,
                    cells: y,
                    ends: second,
                },
            ) => {
                if a == b {
                    return false;
                }
                // Across the same cell always takes priority over a shared corner.
                if intersects(x, y) {
                    return orthogonal;
                }
                if !intersects(p, q) {
                    return false;
                }
                let (Some([dx, dy]), Some([ex, ey])) =
                    (unit_direction(*first), unit_direction(*second))
                else {
                    return false;
                };
                if (dx * ey - dy * ex).abs() < 1e-6 {
                    orthogonal
                } else {
                    diagonal
                }
            }
            (
                Cell {
                    slot: a, edges: p, ..
                },
                Edge {
                    slot: b, cells: q, ..
                },
            )
            | (
                Edge {
                    slot: b, cells: q, ..
                },
                Cell {
                    slot: a, edges: p, ..
                },
            ) => half && orthogonal && p.contains(b) && q.contains(a),
            (
                Vertex {
                    slot: a, edges: p, ..
                },
                Edge {
                    slot: b,
                    vertices: q,
                    ..
                },
            )
            | (
                Edge {
                    slot: b,
                    vertices: q,
                    ..
                },
                Vertex {
                    slot: a, edges: p, ..
                },
            ) => half && orthogonal && p.contains(b) && q.contains(a),
            (
                Cell {
                    slot: a,
                    vertices: p,
                    ..
                },
                Vertex {
                    slot: b, cells: q, ..
                },
            )
            | (
                Vertex {
                    slot: b, cells: q, ..
                },
                Cell {
                    slot: a,
                    vertices: p,
                    ..
                },
            ) => half && diagonal && p.contains(b) && q.contains(a),
        }
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Chain {
    nodes: Vec<Node>,
    directions: Directions,
}

impl Chain {
    pub(crate) fn allowed(&self) -> Option<bool> {
        if self.nodes.len() < 2 || !self.nodes.iter().all(Node::valid) {
            return None;
        }
        Some(
            self.nodes
                .windows(2)
                .all(|p| p[0].joins(&p[1], self.directions)),
        )
    }
}
