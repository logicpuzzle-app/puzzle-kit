use super::*;

/// A segment is a Boolean variable. Its incidence is independent of whether
/// vertices are cell centers (Masyu/Yajilin) or lattice points (Slitherlink).
struct Edges<'a> {
    points: &'a Rect,
    links: Vec<Cells>,
    adj: Vec<Cells>,
}

impl<'a> Edges<'a> {
    fn new(points: &'a Rect) -> Self {
        let mut links = vec![vec![]; points.n];
        let mut count = 0;
        for dir in [(0, 1), (1, 0)] {
            for i in 0..points.n {
                if let Some(j) = points.step(i, dir) {
                    links[i].push(count);
                    links[j].push(count);
                    count += 1;
                }
            }
        }
        let mut adj = vec![vec![]; count];
        for row in &links {
            for &e in row {
                adj[e].extend(row.iter().copied().filter(|&f| f != e));
            }
        }
        Self { points, links, adj }
    }
    fn id(&self, i: usize, dir: (isize, isize)) -> Option<usize> {
        let j = self.points.step(i, dir)?;
        self.links[i]
            .iter()
            .copied()
            .find(|e| self.links[j].contains(e))
    }
    fn model(&self, extra: usize) -> Model {
        let mut m = Model::new(vec![BOTH; self.adj.len() + extra]);
        m.count((0..self.adj.len()).collect(), 1, self.adj.len());
        // Every cut through a closed circuit carries even flow.
        for c in 0..self.points.w - 1 {
            m.even(
                (c..self.points.n)
                    .step_by(self.points.w)
                    .filter_map(|i| self.id(i, (0, 1)))
                    .collect(),
            );
        }
        for row in 0..self.points.h - 1 {
            let first = row * self.points.w;
            m.even(
                (first..first + self.points.w)
                    .filter_map(|i| self.id(i, (1, 0)))
                    .collect(),
            );
        }
        m
    }
    fn solve(&self, m: Model, limit: usize) -> ResultBoard {
        ResultBoard::from_bits(
            m.search(limit, |s| search::connect(s, &self.adj, YES)),
            self.adj.len(),
        )
    }
}

pub(super) fn slither(b: &Rect, labels: Labels, limit: usize) -> Option<ResultBoard> {
    let points = Rect::new(b.h + 1, b.w + 1);
    let edges = Edges::new(&points);
    let mut m = edges.model(0);
    for links in &edges.links {
        m.table(links.clone(), |v| matches!(v.count_ones(), 0 | 2));
    }
    for (i, clue) in b.labels(labels)?.into_iter().enumerate() {
        let Some(n) = clue else {
            continue;
        };
        if n == -1 {
            continue;
        }
        if !(0..=4).contains(&n) {
            return None;
        }
        let p = i + i / b.w;
        m.count(
            vec![
                edges.id(p, (0, 1))?,
                edges.id(p, (1, 0))?,
                edges.id(p + points.w, (0, 1))?,
                edges.id(p + 1, (1, 0))?,
            ],
            n as usize,
            n as usize,
        );
    }
    Some(edges.solve(m, limit))
}

pub(super) fn mashu(b: &Rect, pearls: Labels, limit: usize) -> Option<ResultBoard> {
    let edges = Edges::new(b);
    let mut m = edges.model(0);
    for (i, pearl) in b.labels(pearls)?.into_iter().enumerate() {
        let Some(kind) = pearl else {
            m.table(edges.links[i].clone(), |v| matches!(v.count_ones(), 0 | 2));
            continue;
        };
        if !matches!(kind, 1 | 2) {
            return None;
        }
        let vars: Cells = DIRS.iter().filter_map(|&dir| edges.id(i, dir)).collect();
        let vertical = DIRS[..2]
            .iter()
            .filter(|&&d| edges.id(i, d).is_some())
            .count();
        let mask = (1u16 << vertical) - 1;
        m.table(vars, |v| {
            v.count_ones() == 2 && ((v & mask).count_ones() == 1) == (kind == 2)
        });
        if kind == 2 {
            // Both legs of a black turn continue one segment farther.
            for d in DIRS {
                let Some(j) = b.step(i, d) else {
                    continue;
                };
                let link = edges.id(i, d)?;
                if let Some(next) = edges.id(j, d) {
                    m.either(vec![(link, NO), (next, YES)]);
                } else {
                    m.set(link, NO);
                }
            }
        } else {
            // A white pearl cannot have both neighbors continuing straight.
            for [a, c] in [[DIRS[0], DIRS[1]], [DIRS[2], DIRS[3]]] {
                let beyond = |dir| edges.id(b.step(i, dir)?, dir);
                if let (Some(x), Some(y)) = (beyond(a), beyond(c)) {
                    m.count(vec![x, edges.id(i, a)?, y], 0, 2);
                }
            }
        }
    }
    Some(edges.solve(m, limit))
}

pub(super) fn yajilin(
    b: &Rect,
    arrows: Vec<(usize, i64, isize, isize)>,
    unused: Cells,
    limit: usize,
) -> Option<ResultBoard> {
    let edges = Edges::new(b);
    let offset = edges.adj.len();
    let mut m = edges.model(b.n);
    let mut blocked = vec![false; b.n];
    for i in unused {
        if std::mem::replace(blocked.get_mut(i)?, true) {
            return None;
        }
    }
    for (i, n, dr, dc) in arrows {
        if std::mem::replace(blocked.get_mut(i)?, true) {
            return None;
        }
        if n < -1 || !DIRS.contains(&(dr, dc)) && (dr, dc) != (0, 0) {
            return None;
        }
        if n == -1 || (dr, dc) == (0, 0) {
            continue;
        }
        if n > b.n as i64 {
            return Some(ResultBoard::empty(Status::Unsolvable));
        }
        let vars = b.ray(i, (dr, dc)).map(|j| j + offset).collect();
        m.count(vars, n as usize, n as usize);
    }
    b.separated(&mut m, offset);
    for (i, links) in edges.links.iter().enumerate() {
        let mut vars = links.clone();
        vars.push(offset + i);
        if blocked[i] {
            for v in vars {
                m.set(v, NO);
            }
        } else {
            let shade = 1u16 << links.len();
            m.table(vars, |v| {
                v == shade || v & shade == 0 && v.count_ones() == 2
            });
        }
    }
    Some(edges.solve(m, limit))
}
