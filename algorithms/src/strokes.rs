//! Expand submitted, axis-aligned strokes along actual incidences. Endpoints,
//! edges and incident cells have separate, request-local numbering.
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};

type Pos = [i64; 2];
type Pair = [usize; 2];

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
enum Geometry {
    Centers,
    Vertices,
    // A rectangular wall must also separate the two expected cell positions.
    Boundary {
        cells: Vec<Pos>,
        sides: Vec<Vec<usize>>,
    },
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Strokes {
    geometry: Geometry,
    points: Vec<Option<Pos>>,
    edges: Vec<Pair>,
    lines: Vec<Pair>,
}

#[derive(Serialize, Copy, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
enum Direction {
    Up,
    Down,
    Left,
    Right,
}

impl Direction {
    fn opposite(self) -> Self {
        match self {
            Self::Up => Self::Down,
            Self::Down => Self::Up,
            Self::Left => Self::Right,
            Self::Right => Self::Left,
        }
    }
}

#[derive(Serialize, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
enum Shape {
    Straight,
    Curve,
    Other,
}

#[derive(Serialize)]
pub(crate) struct Traced {
    paths: Vec<Vec<usize>>,
    junctions: Vec<(usize, Vec<Direction>, Shape)>,
}

struct Boundary {
    positions: BTreeMap<Pos, usize>,
    sides: Vec<Vec<usize>>,
}

impl Boundary {
    fn check(&self, edge: usize, [r, c]: Pos, [y, x]: Pos) -> Option<()> {
        let origin = [r.min(y), c.min(x)];
        let mut other = origin;
        let dim = usize::from(r != y);
        other[dim] = other[dim].checked_sub(1)?;
        let expected = [self.positions.get(&origin), self.positions.get(&other)];
        let actual = self.sides.get(edge)?;
        if actual.len() != expected.iter().flatten().count()
            || !expected.into_iter().flatten().all(|i| actual.contains(i))
        {
            return None;
        }
        Some(())
    }
}

fn pair(a: usize, b: usize) -> Pair {
    [a.min(b), a.max(b)]
}

impl Strokes {
    pub(crate) fn trace(self) -> Option<Traced> {
        let centers = matches!(self.geometry, Geometry::Centers);
        let boundary = match self.geometry {
            Geometry::Boundary { cells, sides } => {
                let mut positions = BTreeMap::new();
                for (i, pos) in cells.into_iter().enumerate() {
                    if positions.insert(pos, i).is_some() {
                        return None;
                    }
                }
                if sides.len() != self.edges.len() {
                    return None;
                }
                Some(Boundary { positions, sides })
            }
            _ => None,
        };
        // A missing or repeated vertex index only prevents strokes which
        // need that position. Unrelated, directly identified edges survive.
        let mut points = BTreeMap::new();
        for (i, &pos) in self.points.iter().enumerate() {
            if let Some(pos) = pos {
                points
                    .entry(pos)
                    .and_modify(|v| *v = None)
                    .or_insert(Some(i));
            }
        }
        let mut edges = BTreeMap::new();
        for (i, [a, b]) in self.edges.into_iter().enumerate() {
            if a == b || a.max(b) >= self.points.len() || edges.insert(pair(a, b), i).is_some() {
                return None;
            }
        }
        let mut paths = Vec::new();
        let mut used = BTreeSet::new();
        let mut directions = BTreeMap::<usize, Vec<Direction>>::new();
        // Bound expansion of repeated long vertex strokes in one request.
        let mut remaining = 1_048_576_usize;
        for [from, to] in self.lines {
            let start = self.points.get(from).copied()??;
            let end = self.points.get(to).copied()??;
            if points.get(&start)? != &Some(from) || points.get(&end)? != &Some(to) {
                return None;
            }
            let (axis, forward) = match (start[0] == end[0], start[1] == end[1]) {
                (true, false) => (1, Direction::Right),
                (false, true) => (0, Direction::Down),
                _ => return None,
            };
            let length = usize::try_from(end[axis].abs_diff(start[axis])).ok()?;
            if length > edges.len() {
                return None;
            }
            remaining = remaining.checked_sub(length)?;
            let (step, dir) = if start[axis] < end[axis] {
                (1, forward)
            } else {
                (-1, forward.opposite())
            };
            let mut pos = start;
            let mut a = from;
            let mut path = Vec::with_capacity(length);
            for _ in 0..length {
                let prev = pos;
                pos[axis] += step;
                let b = (*points.get(&pos)?)?;
                let edge = *edges.get(&pair(a, b))?;
                if let Some(boundary) = &boundary {
                    boundary.check(edge, prev, pos)?;
                }
                if centers {
                    // A double bridge is a single annotated stroke. Two
                    // overlapping records are never a replacement for it.
                    if !used.insert(edge) {
                        return None;
                    }
                    directions.entry(a).or_default().push(dir);
                    directions.entry(b).or_default().push(dir.opposite());
                }
                path.push(edge);
                a = b;
            }
            paths.push(path);
        }
        let junctions = directions
            .into_iter()
            .map(|(slot, dirs)| {
                let shape = match dirs.as_slice() {
                    [a, b] if a.opposite() == *b => Shape::Straight,
                    [_, _] => Shape::Curve,
                    _ => Shape::Other,
                };
                (slot, dirs, shape)
            })
            .collect();
        Some(Traced { paths, junctions })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn strokes(geometry: Geometry) -> Strokes {
        // Slots are deliberately neither row-major nor edge order.
        Strokes {
            geometry,
            points: vec![
                Some([4, 1]),
                Some([3, 0]),
                Some([3, 2]),
                Some([3, 1]),
                Some([4, 2]),
            ],
            edges: vec![[3, 1], [0, 3], [2, 3], [2, 4], [0, 4]],
            lines: vec![[2, 1], [4, 2]],
        }
    }

    #[test]
    fn edge_order_and_turns() {
        use Direction::*;
        let result = strokes(Geometry::Centers).trace().unwrap();
        assert_eq!(result.paths, [vec![2, 0], vec![3]]);
        assert_eq!(
            result.junctions,
            [
                (1, vec![Right], Shape::Other),
                (2, vec![Left, Down], Shape::Curve),
                (3, vec![Right, Left], Shape::Straight),
                (4, vec![Up], Shape::Other),
            ]
        );
        let mut t = strokes(Geometry::Centers);
        t.lines.push([0, 3]);
        assert_eq!(
            t.trace().unwrap().junctions[3],
            (3, vec![Right, Left, Down], Shape::Other)
        );
    }

    #[test]
    fn reject_gaps_duplicates_and_bad_directions() {
        for pair in [[1, 0], [1, 1], [2, 3], [3, 2], [4, 5], [2, usize::MAX]] {
            let mut t = strokes(Geometry::Centers);
            t.lines.push(pair);
            assert!(t.trace().is_none());
        }
        let mut t = strokes(Geometry::Centers);
        t.edges.remove(2);
        assert!(t.trace().is_none());
        let mut t = strokes(Geometry::Vertices);
        t.edges.push([1, 3]);
        assert!(t.trace().is_none());
        let mut t = strokes(Geometry::Vertices);
        t.points[3] = Some([3, i64::MAX]);
        t.points[1] = Some([3, i64::MIN]);
        t.lines = vec![[3, 1]];
        assert!(t.trace().is_none());
    }

    #[test]
    fn vertex_indices_are_scoped_to_the_used_path() {
        for ambiguous in [None, Some([3, 1]), Some([3, 0])] {
            let mut t = strokes(Geometry::Vertices);
            if ambiguous.is_none() {
                t.points[3] = None;
            } else {
                t.points.push(ambiguous);
            }
            assert!(t.trace().is_none());
        }
        let mut t = strokes(Geometry::Vertices);
        t.points[0] = None;
        t.points.push(Some([-5, -4]));
        t.points.push(Some([-5, -4]));
        t.lines.push([1, 2]);
        let result = t.trace().unwrap();
        assert_eq!(result.paths, [vec![2, 0], vec![3], vec![0, 2]]);
        assert!(result.junctions.is_empty());
    }

    #[test]
    fn walls_use_the_cells_on_either_side() {
        let walls = |sides| {
            strokes(Geometry::Boundary {
                cells: vec![[3, 1], [3, 0], [2, 0]],
                sides,
            })
            .trace()
        };
        let sides = vec![vec![2, 1], vec![0, 1], vec![0], vec![0], vec![0]];
        assert!(walls(sides.clone()).is_some());
        for bad in [vec![1], vec![1, 1], vec![2, 0], vec![0, 1, 2], vec![1, 3]] {
            let mut edit = sides.clone();
            edit[0] = bad;
            assert!(walls(edit).is_none());
        }
        let mut bad = sides;
        bad[3] = vec![1];
        assert!(walls(bad).is_none());
    }
}
