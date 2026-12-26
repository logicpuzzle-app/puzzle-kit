//! Geometry for the polygon and hexagon collections. Coordinates are measured in
//! diagram units. Face slots and storage sites are local to one collection.
//! Actual grid references remain with the caller.
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};

mod hex;
mod projections;
pub(super) use hex::hexagons;
#[cfg(test)]
mod tests;
mod tiles;

type Point = [f64; 2];
type Key = [i32; 2];
type Pair = [usize; 2];

#[derive(Deserialize, Clone, Copy)]
#[serde(rename_all = "kebab-case")]
pub(super) enum Format {
    OutlinedCells,
    CubeFaces,
    PerspectiveProjection,
    MergedSquares,
    ArchedStrips,
    SubdividedSquares,
    StackedCubes,
    IrregularTiling,
    Rhombuses,
}

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize)]
struct Cube {
    x: usize,
    y: usize,
    z: usize,
}

#[derive(Serialize)]
struct Face {
    row: usize,
    col: usize,
    points: Vec<Point>,
    center: Point,
    span: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    cube: Option<Cube>,
}
impl Face {
    fn new(points: Vec<Point>, center: Point, span: f64) -> Self {
        Self {
            row: 0,
            col: 0,
            points,
            center,
            span,
            cube: None,
        }
    }
}

#[derive(Serialize)]
struct Bridge {
    ends: Pair,
    path: [Point; 3],
}

#[derive(Serialize, Default)]
pub(super) struct Diagram {
    size: usize,
    h: usize,
    w: usize,
    side: usize,
    faces: Vec<Face>,
    adj: Vec<BTreeSet<usize>>,
    bridges: Vec<Bridge>,
    markers: Vec<Point>,
    #[serde(skip)]
    contacts: Vec<Pair>,
}

impl Diagram {
    fn new(size: usize, h: usize, w: usize) -> Self {
        Self {
            size,
            h,
            w,
            ..Self::default()
        }
    }
}

impl Format {
    fn sizes(self) -> &'static [usize] {
        use Format::*;
        match self {
            OutlinedCells => &[6, 8, 10],
            CubeFaces | PerspectiveProjection | ArchedStrips | StackedCubes => &[3, 4],
            MergedSquares | IrregularTiling => &[5, 7],
            SubdividedSquares => &[4, 5, 7],
            Rhombuses => &[2, 3],
        }
    }

    fn build(self, size: usize) -> Option<Diagram> {
        use Format::*;
        match self {
            OutlinedCells => tiles::outlined(size),
            CubeFaces => Some(projections::cube(size)),
            PerspectiveProjection => Some(projections::perspective(size)),
            MergedSquares => Some(tiles::merged(size)),
            ArchedStrips => Some(tiles::strips(size)),
            SubdividedSquares => Some(tiles::subdivided(size)),
            StackedCubes => Some(projections::stacked(size)),
            IrregularTiling => Some(tiles::irregular(size)),
            Rhombuses => Some(projections::rhombuses(size)),
        }
    }

    /// Grow the storage square one row and column at a time. Only a face
    /// with the same ordered outline and cube position keeps a site on resize.
    pub(super) fn diagrams(self) -> Option<Vec<Diagram>> {
        let mut sites = BTreeMap::new();
        let mut result = Vec::new();
        for &size in self.sizes() {
            let mut diagram = self.build(size)?;
            let mut outlines = BTreeSet::new();
            let mut loops = Vec::new();
            for face in &mut diagram.faces {
                if !face.span.is_finite()
                    || face.span <= 0.
                    || face.center.iter().any(|n| !n.is_finite())
                {
                    return None;
                }
                let corners = face
                    .points
                    .iter()
                    .copied()
                    .map(key)
                    .collect::<Option<Vec<_>>>()?;
                let next = sites.len();
                let n = *sites.entry((face.cube, corners.clone())).or_insert(next);
                if !outlines.insert(n) {
                    return None;
                }
                let side = n.isqrt();
                let offset = n - side * side;
                (face.row, face.col) = if offset <= side {
                    (side, offset)
                } else {
                    (2 * side - offset, side)
                };
                loops.push(corners);
            }
            let extra = diagram
                .bridges
                .iter()
                .map(|b| b.ends)
                .chain(diagram.contacts.iter().copied());
            diagram.adj = adjacency(&loops, extra)?;
            diagram.side = sites.len().checked_sub(1)?.isqrt() + 1;
            result.push(diagram);
        }
        Some(result)
    }
}

// The collection rounds projected corners to at most three decimals.
// Integer incidence is exact. Never snap two different points together.
fn key(p: Point) -> Option<Key> {
    let values = p.map(|v| (v * 1000.).round() as i32);
    (values.map(|v| f64::from(v) / 1000.) == p).then_some(values)
}

fn adjacency(
    loops: &[Vec<Key>],
    extra: impl Iterator<Item = Pair>,
) -> Option<Vec<BTreeSet<usize>>> {
    let mut axes: [BTreeMap<i32, BTreeSet<i32>>; 2] = Default::default();
    for p in loops.iter().flatten() {
        for axis in 0..2 {
            axes[axis].entry(p[1 - axis]).or_default().insert(p[axis]);
        }
    }
    let mut adj = vec![BTreeSet::new(); loops.len()];
    let mut owners = BTreeMap::new();
    for (slot, corners) in loops.iter().enumerate() {
        if corners.len() < 3 {
            return None;
        }
        let mut boundary = Vec::new();
        for (i, &a) in corners.iter().enumerate() {
            let b = corners[(i + 1) % corners.len()];
            boundary.push(a);
            // Split long sides at a neighbor's endpoints without changing
            // the vertex list exported by the collection.
            if let Some(axis) = (0..2).find(|&i| a[1 - i] == b[1 - i]) {
                let values = axes[axis].get(&a[1 - axis])?;
                let low = a[axis].min(b[axis]);
                let high = a[axis].max(b[axis]);
                if low == high {
                    return None;
                }
                let interior = values.range(low + 1..high).map(|&n| {
                    let mut point = a;
                    point[axis] = n;
                    point
                });
                if a[axis] < b[axis] {
                    boundary.extend(interior);
                } else {
                    boundary.extend(interior.rev());
                }
            }
        }
        if boundary.iter().collect::<BTreeSet<_>>().len() != boundary.len() {
            return None;
        }
        for (i, &a) in boundary.iter().enumerate() {
            let b = boundary[(i + 1) % boundary.len()];
            let edge = (a.min(b), a.max(b));
            // A paired edge has no remaining slot for a third owner.
            let first = owners.entry(edge).or_insert(Some(slot));
            if *first != Some(slot) {
                let other = first.take()?;
                adj[slot].insert(other);
                adj[other].insert(slot);
            }
        }
    }
    for [a, b] in extra {
        if a == b {
            return None;
        }
        adj.get_mut(a)?.insert(b);
        adj.get_mut(b)?.insert(a);
    }
    Some(adj)
}
