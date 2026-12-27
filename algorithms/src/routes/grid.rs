use super::{Deserialize, Directions};

type Pos = [i32; 2];

// Coordinates include the outer margin, which can be negative relative
// to a playable cell. Bound the deltas before allocating a path.
const LIMIT: i32 = 65_536;

#[derive(Deserialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "kebab-case")]
enum Kind {
    Cell,
    Vertex,
    EdgeH,
    EdgeV,
}

#[derive(Deserialize, Copy, Clone)]
struct Point(Kind, i32, i32);

impl Point {
    fn pos(self) -> Option<Pos> {
        let valid = -LIMIT..=LIMIT;
        (valid.contains(&self.1) && valid.contains(&self.2)).then_some([self.1, self.2])
    }

    // A doubled lattice represents centers, corners and both kinds of
    // midpoint exactly, without separate cases for the order of endpoints.
    fn doubled(self) -> Option<Pos> {
        let [r, c] = self.pos()?;
        let [dy, dx] = match self.0 {
            Kind::Vertex => [0, 0],
            Kind::Cell => [1, 1],
            Kind::EdgeH => [0, 1],
            Kind::EdgeV => [1, 0],
        };
        Some([2 * r + dy, 2 * c + dx])
    }
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct GridPath {
    from: Point,
    to: Point,
    directions: Directions,
}

impl GridPath {
    /// The direction preview also permits an oblique drag if both modes
    /// are active. The interpolation itself still requires straight steps.
    pub(crate) fn heading(&self) -> Option<bool> {
        let [a, b] = self.from.pos()?;
        let [c, d] = self.to.pos()?;
        Some(if a == c || b == d {
            self.directions.orthogonal
        } else if (c - a).abs() == (d - b).abs() {
            self.directions.diagonal
        } else {
            self.directions.orthogonal && self.directions.diagonal
        })
    }

    pub(crate) fn interpolate(&self) -> Option<Vec<Pos>> {
        let dirs = self.directions;
        let [r, c] = self.from.pos()?;
        let [y, x] = self.to.pos()?;
        if self.from.0 != self.to.0 {
            if !dirs.half {
                return None;
            }
            let [a, b] = self.from.doubled()?;
            let [u, v] = self.to.doubled()?;
            return match ((a - u).abs(), (b - v).abs()) {
                (1, 0) | (0, 1) if dirs.orthogonal => Some(vec![[y, x]]),
                (1, 1) if dirs.diagonal => Some(vec![[y, x]]),
                _ => None,
            };
        }
        let (dy, dx) = (y - r, x - c);
        let len = dy.abs().max(dx.abs());
        if len == 0
            || len > LIMIT
            || !(if dy == 0 || dx == 0 {
                dirs.orthogonal
            } else {
                dirs.diagonal && dy.abs() == dx.abs()
            })
        {
            return None;
        }
        Some(
            (1..=len)
                .map(|i| [r + dy.signum() * i, c + dx.signum() * i])
                .collect(),
        )
    }
}

/// Compatibility snapping applies to rectangular grid vertices only.
/// Bounds are inclusive. No coordinate is synthesized for a missing node.
#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Snap {
    from: Pos,
    to: Pos,
    bounds: Pos,
    delta: [f64; 2],
    directions: Directions,
}

impl Snap {
    pub(crate) fn trace(&self) -> Option<Vec<Pos>> {
        let [h, w] = self.bounds;
        let inside = |[r, c]: Pos| (0..=h).contains(&r) && (0..=w).contains(&c);
        if h > LIMIT
            || w > LIMIT
            || !inside(self.from)
            || !inside(self.to)
            || self.from == self.to
            || self.delta.iter().any(|d| !d.is_finite())
        {
            return None;
        }
        let [r, c] = self.from;
        let [y, x] = self.to;
        let (dy, dx) = (y - r, x - c);
        if self.directions.orthogonal {
            // Keep the dominant pointer axis. The caller has already tried
            // the original straight segment, including exact diagonals.
            let [px, py] = self.delta;
            let [a, b] = if dy == 0 || (dx != 0 && px.abs() >= py.abs()) {
                [r, x]
            } else {
                [y, c]
            };
            return GridPath {
                from: Point(Kind::Vertex, r, c),
                to: Point(Kind::Vertex, a, b),
                directions: self.directions,
            }
            .interpolate();
        }
        if !self.directions.diagonal || (dy - dx) % 2 != 0 || h == 0 || w == 0 {
            return None;
        }
        // With diagonal-only moves on a rectangle, parity is invariant and
        // the minimum step count is the larger absolute displacement. At
        // each step preserve the old drag tie order among shortest moves.
        // Only the output needs space, even on a large square board.
        let preferred = [dy.signum(), dx.signum()];
        let moves = [preferred, [1, 1], [1, -1], [-1, 1], [-1, -1]];
        let distance = |[a, b]: Pos| (y - a).abs().max((x - b).abs());
        let mut current = self.from;
        let mut path = Vec::new();
        for remaining in (0..distance(current)).rev() {
            current = moves
                .iter()
                .filter(|[a, b]| *a != 0 && *b != 0)
                .map(|[a, b]| [current[0] + a, current[1] + b])
                .find(|&p| inside(p) && distance(p) == remaining)?;
            path.push(current);
        }
        (current == self.to).then_some(path)
    }
}
