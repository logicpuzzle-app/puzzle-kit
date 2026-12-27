//! Geometry of existing directed strokes. No persistent IDs cross this
//! boundary. All anchors and line indices belong to one host projection.
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

mod chain;
mod groups;
#[cfg(test)]
mod tests;

type Point = [f64; 2];
type Ends = [usize; 2];
type Order = Vec<(usize, bool)>;

const JOIN: f64 = 0.1;
const ANGLE: f64 = 0.01;
const MAX_SEGMENTS: usize = 262_144;

#[derive(Deserialize)]
pub(crate) struct Stroke([Point; 2], Option<Ends>, Option<bool>);

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(crate) enum Request {
    Near(Point, Point, f64),
    Direction(Point, Point),
    Aligned(Point, Point, f64),
    Join([Stroke; 2]),
    Groups {
        lines: Vec<Stroke>,
        collinear: bool,
    },
    Custom {
        count: usize,
        links: Vec<Ends>,
    },
    Chain {
        lines: Vec<Stroke>,
        mode: chain::Mode,
        point: Option<Point>,
    },
    Split {
        lines: Vec<Stroke>,
        order: Order,
        bounds: [Point; 2],
        at: usize,
    },
}

#[derive(Serialize)]
#[serde(untagged)]
pub(crate) enum Reply {
    Flag(bool),
    Direction(Point),
    Groups(Vec<Vec<usize>>),
    Chain(chain::Trace),
    Split([Option<chain::Path>; 2]),
}

fn close(a: Point, b: Point, t: f64) -> bool {
    (a[0] - b[0]).abs() < t && (a[1] - b[1]).abs() < t
}
fn aligned(a: Point, b: Point, t: f64) -> bool {
    (a[0] * b[1] - a[1] * b[0]).abs() < t
}
fn direction(a: Point, b: Point) -> Option<Point> {
    let (x, y) = (b[0] - a[0], b[1] - a[1]);
    let len = (x * x + y * y).sqrt();
    if len == 0.0 {
        return Some([0., 0.]);
    }
    len.is_finite().then(|| [x / len, y / len])
}

struct Node {
    pos: Point,
    incident: Vec<usize>,
}

struct Edge {
    ends: Ends,
    direction: Point,
    forward: Option<bool>,
}

struct Drawing {
    nodes: Vec<Node>,
    edges: Vec<Edge>,
}

impl Drawing {
    fn new(lines: Vec<Stroke>) -> Option<Self> {
        if lines.len() > MAX_SEGMENTS {
            return None;
        }
        let mut nodes = Vec::<Node>::new();
        let mut edges = Vec::with_capacity(lines.len());
        let mut anchors = vec![None::<usize>; lines.len() * 2];
        // Coordinate-only inputs are a separate namespace. A board-backed
        // endpoint can never be joined to one of these by proximity.
        let mut raw = BTreeMap::<[i64; 2], usize>::new();
        for (i, Stroke(points, refs, forward)) in lines.into_iter().enumerate() {
            let mut ends = [0, 0];
            for (j, pos) in points.into_iter().enumerate() {
                let next = nodes.len();
                let key = if let Some(pair) = refs {
                    *anchors.get_mut(pair[j])?.get_or_insert(next)
                } else {
                    if pos.iter().any(|n| n.abs() > 1e12) {
                        return None;
                    }
                    let [x, y] = pos.map(|n| (n / JOIN).floor() as i64);
                    let mut found = None;
                    for dx in -1..=1 {
                        for dy in -1..=1 {
                            if let Some(&k) = raw.get(&[x + dx, y + dy])
                                && close(nodes[k].pos, pos, JOIN)
                                && found.replace(k).is_some()
                            {
                                return None;
                            }
                        }
                    }
                    if let Some(k) = found {
                        k
                    } else {
                        if raw.insert([x, y], next).is_some() {
                            return None;
                        }
                        next
                    }
                };
                if key == next {
                    nodes.push(Node {
                        pos,
                        incident: vec![],
                    });
                } else if refs.is_some() && nodes[key].pos != pos {
                    return None;
                }
                nodes[key].incident.push(i);
                ends[j] = key;
            }
            let d = direction(points[0], points[1])?;
            if ends[0] == ends[1] || d == [0., 0.] {
                return None;
            }
            edges.push(Edge {
                ends,
                direction: d,
                forward,
            });
        }
        Some(Self { nodes, edges })
    }
}

impl Request {
    pub(crate) fn evaluate(self) -> Option<Reply> {
        use Request::*;
        Some(match self {
            Near(a, b, t) => Reply::Flag(close(a, b, t)),
            Direction(a, b) => Reply::Direction(direction(a, b)?),
            Aligned(a, b, t) => Reply::Flag(aligned(a, b, t)),
            Join(pair) => {
                let drawing = Drawing::new(pair.into())?;
                let [a, b] = drawing.edges.as_slice() else {
                    return None;
                };
                let (u, v) = (a.direction, b.direction);
                Reply::Flag(
                    a.ends[1] == b.ends[0]
                        && aligned(u, v, ANGLE)
                        && u[0] * v[0] + u[1] * v[1] >= 0.,
                )
            }
            Custom { count, links } => Reply::Groups(groups::custom(count, links)?),
            Groups { lines, collinear } => Reply::Groups(Drawing::new(lines)?.groups(collinear)),
            Chain { lines, mode, point } => Reply::Chain(Drawing::new(lines)?.trace(mode, point)?),
            Split {
                lines,
                order,
                bounds,
                at,
            } => Reply::Split(Drawing::new(lines)?.split(order, bounds, at)?),
        })
    }
}
