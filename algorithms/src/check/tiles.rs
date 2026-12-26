//! Rules for boards with submitted diagonals or shaded corners. Cell
//! references are scoped indices into Grid. Only vertex clues are a
//! rectangular array in the board's current vertex order.
use super::*;
use crate::graph::cycle;
use crate::sectors::{SHAPES, white_sectors};
use std::collections::BTreeSet;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(super) enum Input {
    Slant {
        vertices: Vec<Option<u8>>,
        marks: Labels,
    },
    Shakashaka {
        given: Labels,
        marks: Labels,
    },
    SlashPack {
        given: Labels,
        marks: Labels,
    },
}

pub(super) fn evaluate(g: &Grid, r: &mut Report, input: Input) -> Option<()> {
    if g.h * g.w != g.len() || g.len() > 65536 {
        return None;
    }
    match input {
        Input::Slant { vertices, marks } => {
            if vertices.len() != (g.w + 1) * (g.h + 1)
                || vertices.iter().flatten().any(|&v| v > 4)
                || marks.iter().any(|&(_, v)| !(1..=2).contains(&v))
            {
                return None;
            }
            let values = g.lookup(&marks)?;
            let missing: Cells = g.all().filter(|&i| values[i].is_none()).collect();
            r.add("slantComplete", (!missing.is_empty()).then_some(missing));
            let mut touching = vec![vec![]; vertices.len()];
            let mut placed = vec![];
            for i in g.all() {
                if let Some(mark) = values[i] {
                    let edge = diagonal(g, i, mark);
                    placed.push(edge);
                    for j in edge {
                        touching[j].push(i);
                    }
                }
            }
            let bad = vertices.iter().enumerate().find_map(|(v, n)| {
                if n.is_none_or(|n| n as usize == touching[v].len()) {
                    return None;
                }
                let (y, x) = (v / (g.w + 1), v % (g.w + 1));
                Some(corners(g, y, x).into_iter().flatten().collect())
            });
            r.add("slantDegree", bad);
            let ring = match cycle(vertices.len(), placed) {
                Some(edges) => {
                    let w = g.w + 1;
                    let mut cells = vec![];
                    for [a, b] in edges {
                        cells.push(g.at((a / w).min(b / w), (a % w).min(b % w))?);
                    }
                    Some(cells)
                }
                None => None,
            };
            r.add("slantCycle", ring);
        }
        Input::Shakashaka { given, marks } => {
            if given.iter().any(|&(_, n)| !(-1..=4).contains(&n)) {
                return None;
            }
            let clues = g.lookup(&given)?;
            let tiles = tiles(g, &clues, &marks, 4)?;
            r.test("shakaTriangle", tiles.iter().any(|&t| t != 0));
            r.add(
                "shakaCount",
                g.all().find_map(|i| {
                    let n = clues[i]?;
                    if n == UNKNOWN
                        || n == g.adj[i].iter().filter(|&&j| tiles[j] != 0).count() as i64
                    {
                        return None;
                    }
                    Some(std::iter::once(i).chain(g.adj[i].iter().copied()).collect())
                }),
            );
            r.add("shakaRectangles", white_corners(g, &clues, &tiles));
        }
        Input::SlashPack { given, marks } => {
            if given
                .iter()
                .any(|&(_, n)| n != UNKNOWN && !(1..=4095).contains(&n))
            {
                return None;
            }
            let clues = g.lookup(&given)?;
            let marks = tiles(g, &clues, &marks, 2)?;
            let mut ends = vec![vec![]; (g.w + 1) * (g.h + 1)];
            for i in g.all().filter(|&i| marks[i] != 0) {
                for v in diagonal(g, i, marks[i]) {
                    ends[v].push(i);
                }
            }
            let lone = ends.into_iter().enumerate().find_map(|(v, ids)| {
                let (y, x) = (v / (g.w + 1), v % (g.w + 1));
                (y > 0 && y < g.h && x > 0 && x < g.w && ids.len() == 1).then_some(ids)
            });
            r.add("slashEndpoint", lone);
            r.add("slashRegions", regions(g, &clues, &marks));
        }
    }
    Some(())
}

fn tiles(g: &Grid, clues: &[Option<i64>], marks: &Labels, max: i64) -> Option<Vec<i64>> {
    let values = g.lookup(marks)?;
    if marks
        .iter()
        .any(|&(i, v)| clues[i].is_some() || !(0..=max).contains(&v))
    {
        return None;
    }
    Some(values.into_iter().map(Option::unwrap_or_default).collect())
}

fn diagonal(g: &Grid, i: usize, mark: i64) -> [usize; 2] {
    let (y, x) = g.pos[i];
    let a = y * (g.w + 1) + x;
    if mark == 1 {
        [a, a + g.w + 2]
    } else {
        [a + 1, a + g.w + 1]
    }
}

fn corners(g: &Grid, y: usize, x: usize) -> [Option<usize>; 4] {
    [(0, 0), (0, 1), (1, 1), (1, 0)].map(|(dy, dx)| g.at(y.checked_sub(dy)?, x.checked_sub(dx)?))
}

// A connected white component can only turn by a convex right angle.
// Straight sides, a full white turn and point contacts are all allowed.
// This also recognizes rectangles tilted by 45 degrees.
fn white_corners(g: &Grid, clues: &[Option<i64>], tiles: &[i64]) -> Violation {
    for y in 0..=g.h {
        for x in 0..=g.w {
            let cells = corners(g, y, x);
            let mut mask = 0;
            for (k, at) in cells.into_iter().enumerate() {
                if let Some(i) = at
                    && clues[i].is_none()
                {
                    mask |= white_sectors(tiles[i] as usize, k);
                }
            }
            if !SHAPES[mask] {
                return Some(cells.into_iter().flatten().collect());
            }
        }
    }
    None
}

// One piece per intact cell, two per diagonal. The first piece touches
// the top side. Glue only the pieces that share an entire grid side.
fn regions(g: &Grid, clues: &[Option<i64>], marks: &[i64]) -> Violation {
    let maximum = clues.iter().flatten().copied().max().unwrap_or(0);
    if maximum <= 0 {
        return Some(vec![]);
    }
    let mut graph = vec![vec![]; 2 * g.len()];
    let mut link = |a: usize, b: usize| {
        graph[a].push(b);
        graph[b].push(a);
    };
    for i in g.all() {
        if let Some(j) = g.step(i, (0, 1)) {
            link(
                2 * i + usize::from(marks[i] == 2),
                2 * j + usize::from(marks[j] == 1),
            );
        }
        if let Some(j) = g.step(i, (1, 0)) {
            link(2 * i + usize::from(marks[i] != 0), 2 * j);
        }
    }
    let pieces = g
        .all()
        .flat_map(|i| 2 * i..=2 * i + usize::from(marks[i] != 0));
    for area in groups(&graph, pieces, |_, _| true) {
        let mut digits = BTreeSet::new();
        let mut count = 0;
        let mut repeated = false;
        for &part in &area {
            if let Some(n) = clues[part / 2] {
                count += 1;
                if n != UNKNOWN && !digits.insert(n) {
                    repeated = true;
                }
            }
        }
        if repeated || count != maximum {
            let mut cells: Cells = area.into_iter().map(|i| i / 2).collect();
            cells.sort_unstable();
            cells.dedup();
            return Some(cells);
        }
    }
    None
}

#[cfg(test)]
mod tests;
