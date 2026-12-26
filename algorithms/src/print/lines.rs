use super::{Grid, Pixel, Point, units};
use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
pub(crate) struct Input {
    points: Vec<Pixel>,
    // Segment slot and its two endpoint slots, in source order. Repeated
    // occurrences of one segment contribute to degree, but are walked once.
    records: Vec<[usize; 3]>,
    trim: Option<Grid>,
    join: bool,
}

#[derive(Serialize)]
pub(super) struct Output {
    added: Vec<Point>,
    paths: Vec<Vec<usize>>,
}

impl Input {
    pub(super) fn trace(self) -> Option<Output> {
        let trim = match self.trim {
            Some(grid) => Some(grid.mask()?),
            None => None,
        };
        if self.points.len() > 262144 || self.records.len() > 262144 {
            return None;
        }
        let mut edges = Vec::new();
        let mut added = Vec::new();
        let mut slots = Vec::new();
        let mut records = Vec::new();
        for [id, a, b] in self.records {
            let pa = *self.points.get(a)?;
            let pb = *self.points.get(b)?;
            if id == slots.len() {
                slots.push([a, b]);
            } else if slots.get(id)? != &[a, b] {
                return None;
            }
            if let Some(mask) = &trim {
                // Border clipping produces new segments for each occurrence.
                // A new tip has no identity outside this particular stroke.
                let offset = edges.len();
                let mut start = Some(a);
                let mut tip = |p| {
                    added.push(p);
                    self.points.len() + added.len() - 1
                };
                let begin = vertex(pa)?;
                let end = vertex(pb)?;
                for [u, v] in units(begin, end)? {
                    let [inside, adjacent] =
                        mask.sides([u[0].min(v[0]), u[1].min(v[1])], u[0] == v[0]);
                    if inside != adjacent {
                        if let Some(s) = start.take()
                            && u != begin
                        {
                            edges.push([s, tip(u)]);
                        }
                    } else if start.is_none() {
                        start = Some(tip(u));
                    }
                }
                if let Some(s) = start
                    && s != b
                {
                    edges.push([s, b]);
                }
                if edges.len() > 262144 {
                    return None;
                }
                records.extend(offset..edges.len());
            } else {
                records.push(id);
            }
        }
        if trim.is_none() {
            edges = slots;
        }
        let paths = if self.join {
            chains(self.points.len() + added.len(), &edges, &records)
        } else {
            records.iter().map(|&i| edges[i].to_vec()).collect()
        };
        Some(Output { added, paths })
    }
}

fn vertex([x, y]: Pixel) -> Option<Point> {
    (x.fract() == 0.0 && y.fract() == 0.0).then_some([x as i32, y as i32])
}

fn chains(count: usize, edges: &[[usize; 2]], records: &[usize]) -> Vec<Vec<usize>> {
    let mut order = Vec::new();
    let mut neighbors = vec![Vec::new(); count];
    for &i in records {
        for p in edges[i] {
            if neighbors[p].is_empty() {
                order.push(p);
            }
            neighbors[p].push(i);
        }
    }
    let mut result = Vec::new();
    let mut used = vec![false; edges.len()];
    let mut walk = |mut p: usize, mut i: usize| {
        if used[i] {
            return;
        }
        let mut path = vec![p];
        while !std::mem::replace(&mut used[i], true) {
            let [a, b] = edges[i];
            p = if p == a { b } else { a };
            path.push(p);
            let [first, second] = neighbors[p].as_slice() else {
                break;
            };
            i = if i == *first { *second } else { *first };
        }
        result.push(path);
    };
    // Preserve each arm at a branch, then visit isolated cycles.
    for p in order {
        if neighbors[p].len() != 2 {
            for &edge in &neighbors[p] {
                walk(p, edge);
            }
        }
    }
    for (i, [p, _]) in edges.iter().enumerate() {
        walk(*p, i);
    }
    result
}
