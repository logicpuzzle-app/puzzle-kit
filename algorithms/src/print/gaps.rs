//! Gaps in a solution stroke crossing a compass digit. Endpoints have
//! already been joined by identity. Match printed marks geometrically,
//! including intermediate cells of a long stroke.
use super::{Pixel, Point};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};

#[derive(Deserialize)]
pub(crate) struct Input {
    paths: Vec<(Vec<Pixel>, bool)>,
    circles: Vec<Pixel>,
    compass: Vec<(Pixel, u8, f64)>,
    origin: Pixel,
    cell: f64,
    margin: f64,
    offset: f64,
}

#[derive(Serialize)]
pub(super) struct Output {
    overlap: bool,
    strokes: Vec<Stroke>,
}

#[derive(Serialize)]
struct Stroke {
    points: Vec<Pixel>,
    moves: Vec<usize>,
    broken: bool,
}

// Printed marks can lie half a cell from a grid corner.
fn key(p: Pixel) -> Option<Point> {
    let q = p.map(|v| 2.0 * v);
    q.iter()
        .all(|v| v.fract() == 0.0 && v.abs() <= 204.0)
        .then(|| q.map(|v| v as i32))
}

impl Input {
    pub(super) fn draw(self) -> Option<Output> {
        if self.cell <= 0.0 || !(0.0..0.5).contains(&self.offset) {
            return None;
        }
        let mut circles = BTreeSet::new();
        for p in self.circles {
            circles.insert(key(p)?);
        }
        let mut digits = BTreeMap::new();
        for (p, d, half) in self.compass {
            if d > 3 || half < 0.0 {
                return None;
            }
            digits.insert((key(p)?, d), half);
        }
        let pos = |p: Pixel| -> Pixel {
            std::array::from_fn(|i| self.margin + (p[i] - self.origin[i]) * self.cell)
        };
        let mut overlap = false;
        let mut strokes = Vec::new();
        let mut total = 0;
        for (path, closed) in self.paths {
            if path.len() < 2 || closed && path.first() != path.last() {
                return None;
            }
            let mut points = vec![pos(path[0])];
            let mut moves = Vec::new();
            for pair in path.windows(2) {
                let a = pair[0];
                let b = pair[1];
                let from = key(a)?;
                let to = key(b)?;
                overlap |= circles.contains(&from) || circles.contains(&to);
                let dx = (to[0] - from[0]) / 2;
                let dy = (to[1] - from[1]) / 2;
                if (to[0] - from[0]) % 2 != 0 || (to[1] - from[1]) % 2 != 0 {
                    return None;
                }
                if dx * dy == 0 {
                    let dir = match (dx.signum(), dy.signum()) {
                        (1, _) => 1,
                        (-1, _) => 2,
                        (_, 1) => 3,
                        _ => 0,
                    };
                    let delta = [dx.signum(), dy.signum()];
                    let at =
                        |n: i32| -> Point { std::array::from_fn(|i| from[i] + 2 * n * delta[i]) };
                    for i in 0..dx.abs() + dy.abs() {
                        let (u, v) = (at(i), at(i + 1));
                        overlap |= circles.contains(&u);
                        let p = pos(u.map(|n| f64::from(n) / 2.0));
                        let along = |d: f64| -> Pixel {
                            std::array::from_fn(|i| p[i] + f64::from(delta[i]) * d)
                        };
                        for (k, t) in [((u, dir), self.offset), ((v, 3 - dir), 1.0 - self.offset)] {
                            if let Some(&half) = digits.get(&k)
                                && half > 0.0
                            {
                                points.push(along(t * self.cell - half));
                                moves.push(points.len());
                                points.push(along(t * self.cell + half));
                            }
                        }
                    }
                }
                points.push(pos(b));
                if total + points.len() > 262144 {
                    return None;
                }
            }
            total += points.len();
            if !points.iter().flatten().all(|n| n.is_finite()) {
                return None;
            }
            // Start a broken cycle after the first gap so that the old
            // start keeps its join, including when that join is a corner.
            let broken = !moves.is_empty();
            if closed && broken {
                let start = moves[0];
                points.remove(0);
                points.rotate_left(start - 1);
                moves.remove(0);
                for m in &mut moves {
                    *m -= start;
                }
            }
            strokes.push(Stroke {
                points,
                moves,
                broken,
            });
        }
        Some(Output { overlap, strokes })
    }
}
