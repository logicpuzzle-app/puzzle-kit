//! The solving ABI is separate from validation. The host resolves the full
//! rectangular Grid into transient cells in playable row-major order. Edge
//! slots enumerate horizontal segments first, then vertical segments.
mod loops;
mod search;
mod shade;
#[cfg(test)]
mod tests;
use search::{BOTH, Conflict, Model, NO, State, Valid, YES};
use serde::{Deserialize, Serialize};
type Labels = Vec<(usize, i64)>;
type Cells = Vec<usize>;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(crate) struct Request {
    height: usize,
    width: usize,
    puzzle: Puzzle,
    limit: Option<usize>,
}

#[derive(Deserialize)]
#[serde(rename_all = "lowercase", deny_unknown_fields)]
enum Puzzle {
    Slither {
        labels: Labels,
    },
    Mashu {
        pearls: Labels,
    },
    Yajilin {
        arrows: Vec<(usize, i64, isize, isize)>,
        unused: Cells,
    },
    Heyawake {
        rooms: Vec<Cells>,
        labels: Labels,
    },
    Nurikabe {
        labels: Labels,
        fixed: Cells,
    },
    Nurimisaki {
        labels: Labels,
    },
}

#[derive(Serialize, PartialEq, Eq, Debug, Clone, Copy)]
#[serde(rename_all = "lowercase")]
pub(super) enum Status {
    Solved,
    Unsolvable,
    Multiple,
    Timeout,
}

#[derive(Serialize, Debug)]
pub(crate) struct ResultBoard {
    status: Status,
    shaded: Cells,
    lines: Cells,
}

impl ResultBoard {
    fn empty(status: Status) -> Self {
        Self {
            status,
            shaded: vec![],
            lines: vec![],
        }
    }
    fn from_bits((status, bits): (Status, Vec<u64>), edge_count: usize) -> Self {
        let mut result = Self::empty(status);
        for (i, value) in bits.into_iter().enumerate() {
            if value != YES {
                continue;
            }
            if i < edge_count {
                result.lines.push(i);
            } else {
                result.shaded.push(i - edge_count);
            }
        }
        result
    }
}

const DIRS: [(isize, isize); 4] = [(-1, 0), (1, 0), (0, -1), (0, 1)];

struct Rect {
    h: usize,
    w: usize,
    n: usize,
    adj: Vec<Cells>,
}
impl Rect {
    fn new(h: usize, w: usize) -> Self {
        let n = h * w;
        let mut rect = Self {
            h,
            w,
            n,
            adj: vec![],
        };
        rect.adj = (0..n)
            .map(|i| DIRS.iter().filter_map(|&d| rect.step(i, d)).collect())
            .collect();
        rect
    }
    fn step(&self, i: usize, (dr, dc): (isize, isize)) -> Option<usize> {
        let r = (i / self.w).checked_add_signed(dr)?;
        let c = (i % self.w).checked_add_signed(dc)?;
        if r >= self.h || c >= self.w {
            return None;
        }
        Some(r * self.w + c)
    }
    fn ray(&self, start: usize, dir: (isize, isize)) -> impl Iterator<Item = usize> + '_ {
        std::iter::successors(self.step(start, dir), move |&i| self.step(i, dir))
    }
    fn labels(&self, entries: Labels) -> Option<Vec<Option<i64>>> {
        let mut values = vec![None; self.n];
        for (i, n) in entries {
            if values.get_mut(i)?.replace(n).is_some() {
                return None;
            }
        }
        Some(values)
    }
    fn lines(&self) -> impl Iterator<Item = Cells> + '_ {
        (0..self.h)
            .map(|r| (r * self.w..(r + 1) * self.w).collect())
            .chain((0..self.w).map(|c| (c..self.n).step_by(self.w).collect()))
    }
    fn squares(&self) -> impl Iterator<Item = Cells> + '_ {
        (0..self.h - 1).flat_map(move |r| {
            (0..self.w - 1).map(move |c| {
                let i = r * self.w + c;
                vec![i, i + 1, i + self.w, i + self.w + 1]
            })
        })
    }
    fn separated(&self, m: &mut Model, offset: usize) {
        for (i, links) in self.adj.iter().enumerate() {
            for &j in links {
                if j > i {
                    m.count(vec![offset + i, offset + j], 0, 1);
                }
            }
        }
    }
}

pub(crate) fn solve(request: Request) -> Option<ResultBoard> {
    let Request {
        height,
        width,
        puzzle,
        limit,
    } = request;
    let limit = limit.unwrap_or(100_000).min(100_000);
    if height == 0 || width == 0 || height.checked_mul(width)? > 4096 || limit == 0 {
        return None;
    }
    let b = Rect::new(height, width);
    match puzzle {
        Puzzle::Slither { labels } => loops::slither(&b, labels, limit),
        Puzzle::Mashu { pearls } => loops::mashu(&b, pearls, limit),
        Puzzle::Yajilin { arrows, unused } => loops::yajilin(&b, arrows, unused, limit),
        Puzzle::Heyawake { rooms, labels } => shade::heyawake(&b, rooms, labels, limit),
        Puzzle::Nurikabe { labels, fixed } => shade::nurikabe(&b, labels, fixed, limit),
        Puzzle::Nurimisaki { labels } => shade::nurimisaki(&b, labels, limit),
    }
}
