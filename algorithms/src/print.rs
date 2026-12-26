//! Geometry for the SVG/PDF importer. Penpa+ cells, grid corners and stroke
//! endpoints are three distinct spaces. None of these numbers are board IDs.
mod gaps;
mod lines;
mod rim;

use serde::Deserialize;
use std::collections::BTreeSet;

type Point = [i32; 2];
type Pixel = [f64; 2];

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum Request {
    Cutouts {
        grid: Grid,
        erased: Vec<Point>,
        borders: Vec<[Point; 2]>,
    },
    Lines(lines::Input),
    Gaps(gaps::Input),
    Rim(rim::Input),
}

impl Request {
    pub(crate) fn evaluate(self) -> Option<Vec<u8>> {
        match self {
            Self::Cutouts {
                grid,
                erased,
                borders,
            } => serde_json::to_vec(&grid.cutouts(erased, borders)?),
            Self::Gaps(input) => serde_json::to_vec(&input.draw()?),
            Self::Lines(input) => serde_json::to_vec(&input.trace()?),
            Self::Rim(input) => serde_json::to_vec(&input.draw()?),
        }
        .ok()
    }
}

#[derive(Deserialize)]
pub(crate) struct Grid {
    cols: i32,
    rows: i32,
    missing: Vec<usize>,
}

impl Grid {
    fn mask(&self) -> Option<Mask> {
        if !(1..=100).contains(&self.cols) || !(1..=100).contains(&self.rows) {
            return None;
        }
        let mut present = vec![true; (self.cols * self.rows) as usize];
        for &i in &self.missing {
            if !std::mem::replace(present.get_mut(i)?, false) {
                return None;
            }
        }
        Some(Mask {
            cols: self.cols,
            rows: self.rows,
            present,
        })
    }

    // Only erased unit sides open to the exterior or to a missing cell
    // remove a cell. A replacement problem border closes the opening.
    fn cutouts(self, erased: Vec<Point>, borders: Vec<[Point; 2]>) -> Option<Vec<usize>> {
        let mut mask = self.mask()?;
        let mut open = BTreeSet::new();
        for [x, y] in erased {
            if x % 2 == 0 && y % 2 == 0 || x % 2 != 0 && y % 2 != 0 {
                return None;
            }
            open.insert([x, y]);
        }
        for [a, b] in borders {
            for [u, v] in units(a, b)? {
                open.remove(&[u[0] + v[0], u[1] + v[1]]);
            }
        }
        let mut pending = Vec::new();
        for x in 0..self.cols {
            pending.extend([[x, -1], [x, self.rows]]);
        }
        for y in 0..self.rows {
            pending.extend([[-1, y], [self.cols, y]]);
        }
        let mut missing = self.missing;
        for &i in &missing {
            pending.push([i as i32 % self.cols, i as i32 / self.cols]);
        }
        while let Some([x, y]) = pending.pop() {
            for [u, v] in [[x, y - 1], [x + 1, y], [x - 1, y], [x, y + 1]] {
                if mask.active(u, v) && open.contains(&[x + u + 1, y + v + 1]) {
                    let i = (v * self.cols + u) as usize;
                    mask.present[i] = false;
                    missing.push(i);
                    pending.push([u, v]);
                }
            }
        }
        Some(missing)
    }
}

struct Mask {
    cols: i32,
    rows: i32,
    present: Vec<bool>,
}
impl Mask {
    fn active(&self, x: i32, y: i32) -> bool {
        x >= 0
            && y >= 0
            && x < self.cols
            && y < self.rows
            && self.present[(y * self.cols + x) as usize]
    }
    // Horizontal sides run to the right and vertical sides run downwards.
    // Return whether the bottom/right cell and its neighbor are present.
    fn sides(&self, [x, y]: Point, vertical: bool) -> [bool; 2] {
        [
            self.active(x, y),
            if vertical {
                self.active(x - 1, y)
            } else {
                self.active(x, y - 1)
            },
        ]
    }
}

// Allow the one-cell padding around a 100x100 Penpa+ board. A free
// diagonal is a stroke but never follows or replaces a unit grid side.
fn units(a: Point, b: Point) -> Option<impl Iterator<Item = [Point; 2]>> {
    if a.into_iter().chain(b).any(|v| !(-101..=101).contains(&v)) {
        return None;
    }
    let dx = b[0] - a[0];
    let dy = b[1] - a[1];
    let steps = if dx * dy == 0 { dx.abs() + dy.abs() } else { 0 };
    let at = move |i| [a[0] + i * dx.signum(), a[1] + i * dy.signum()];
    Some((0..steps).map(move |i| [at(i), at(i + 1)]))
}

#[cfg(test)]
mod tests;
