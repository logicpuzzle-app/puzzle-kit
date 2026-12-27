use super::{Grid, Point};
use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
pub(crate) struct Input {
    grid: Grid,
    outset: Option<f64>,
}

#[derive(Serialize)]
pub(super) struct Geometry {
    // x, y, number of unit strokes to the right, then down. Preserve
    // per-side editability without returning the two endpoints of every
    // stroke across the WASM boundary.
    lines: Vec<[i32; 4]>,
    frames: Vec<Frame>,
}

// Unscaled grid corners and the finished printer-point offset of the
// outside stroke. Applying the page transform is a renderer responsibility.
type Frame = Vec<(i32, i32, f64, f64)>;

impl Input {
    pub(super) fn draw(self) -> Option<Geometry> {
        let mask = self.grid.mask()?;
        if !mask.present.contains(&true) || self.outset.is_some_and(|d| d < 0.0) {
            return None;
        }
        let (w, h) = (mask.cols, mask.rows);
        let mut lines = Vec::new();
        let mut frames = Vec::new();
        if self.grid.missing.is_empty() {
            // Keep row and column order and the four-corner rectangular path.
            lines.extend((1..h).map(|y| [0, y, w, 0]));
            lines.extend((1..w).map(|x| [x, 0, 0, h]));
            frames.push(self.frame(&[[0, 0], [w, 0], [w, h], [0, h]]));
        } else {
            // The playable cell stays on the right. The doubled midpoint
            // of an erased side is only used for paint and never for joining.
            let mut boundary = Vec::new();
            for y in 0..=h {
                for x in 0..=w {
                    let a = [x, y];
                    let mut run = [x, y, 0, 0];
                    for (vertical, b) in [(false, [x + 1, y]), (true, [x, y + 1])] {
                        let [inside, adjacent] = mask.sides(a, vertical);
                        if inside && adjacent {
                            run[2 + usize::from(vertical)] = 1;
                        } else if inside != adjacent {
                            let reverse = if vertical { inside } else { adjacent };
                            boundary.push(if reverse { [b, a] } else { [a, b] });
                        }
                    }
                    if run[2] + run[3] > 0 {
                        lines.push(run);
                    }
                }
            }
            for ring in loops(&boundary, w, h)? {
                frames.push(self.frame(&ring));
            }
        }
        Some(Geometry { lines, frames })
    }

    fn frame(&self, corners: &[Point]) -> Frame {
        let n = corners.len();
        let d = self.outset.unwrap_or_default();
        (0..n)
            .map(|i| {
                let [x, y] = corners[i];
                let a = corners[(i + n - 1) % n];
                let b = corners[(i + 1) % n];
                (
                    x,
                    y,
                    f64::from((b[1] - a[1]).signum()) * d,
                    f64::from((a[0] - b[0]).signum()) * d,
                )
            })
            .collect()
    }
}

fn loops(edges: &[[Point; 2]], w: i32, h: i32) -> Option<Vec<Vec<Point>>> {
    let slot = |[x, y]: Point| (y * (w + 1) + x) as usize;
    let mut outgoing = vec![Vec::new(); ((w + 1) * (h + 1)) as usize];
    for (i, [a, _]) in edges.iter().enumerate() {
        outgoing.get_mut(slot(*a))?.push(i);
    }
    let mut used = vec![false; edges.len()];
    let mut paths = Vec::new();
    for first in 0..edges.len() {
        if used[first] {
            continue;
        }
        let mut i = first;
        let mut ring = Vec::new();
        while !std::mem::replace(&mut used[i], true) {
            let [a, b] = edges[i];
            ring.push(a);
            // At a diagonal contact turn left around the empty quadrant.
            i = match outgoing.get(slot(b))?.as_slice() {
                [one] => *one,
                pair @ [_, _] => *pair.iter().find(|&&j| {
                    let c = edges[j][1];
                    c[0] - b[0] == b[1] - a[1] && c[1] - b[1] == a[0] - b[0]
                })?,
                _ => return None,
            };
        }
        if i != first || ring.len() < 4 {
            return None;
        }
        paths.push(ring);
    }
    Some(paths)
}
