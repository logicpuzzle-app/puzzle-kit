use super::*;

struct Sets {
    parent: Vec<usize>,
    sizes: Vec<usize>,
}

impl Sets {
    fn new(n: usize) -> Self {
        Self {
            parent: (0..n).collect(),
            sizes: vec![1; n],
        }
    }
    fn root(&mut self, mut i: usize) -> usize {
        while self.parent[i] != i {
            self.parent[i] = self.parent[self.parent[i]];
            i = self.parent[i];
        }
        i
    }
    fn join(&mut self, i: usize, j: usize) {
        let (mut a, mut b) = (self.root(i), self.root(j));
        if a == b {
            return;
        }
        if self.sizes[a] < self.sizes[b] {
            std::mem::swap(&mut a, &mut b);
        }
        self.sizes[a] += self.sizes[b];
        self.parent[b] = a;
    }
    fn finish(mut self) -> Vec<Vec<usize>> {
        // Group order and member order follow the input, independent of roots.
        let mut out = Vec::<Vec<usize>>::new();
        let mut group = vec![None; self.parent.len()];
        for i in 0..self.parent.len() {
            let r = self.root(i);
            if self.sizes[r] < 2 {
                continue;
            }
            let k = *group[r].get_or_insert_with(|| {
                out.push(Vec::with_capacity(self.sizes[r]));
                out.len() - 1
            });
            out[k].push(i);
        }
        out
    }
}

pub(super) fn custom(count: usize, links: Vec<Ends>) -> Option<Vec<Vec<usize>>> {
    if count > MAX_SEGMENTS {
        return None;
    }
    let mut sets = Sets::new(count);
    for [a, b] in links {
        if a >= count || b >= count || a == b {
            return None;
        }
        sets.join(a, b);
    }
    Some(sets.finish())
}

impl Drawing {
    pub(super) fn groups(&self, collinear: bool) -> Vec<Vec<usize>> {
        let mut sets = Sets::new(self.edges.len());
        for node in &self.nodes {
            let Some((&first, others)) = node.incident.split_first() else {
                continue;
            };
            if !collinear {
                for &i in others {
                    sets.join(first, i);
                }
                continue;
            }
            let merge = |sets: &mut Sets, a: usize, b: usize| {
                if aligned(self.edges[a].direction, self.edges[b].direction, ANGLE) {
                    sets.join(a, b);
                }
            };
            match others {
                [] => continue,
                &[i] => {
                    merge(&mut sets, first, i);
                    continue;
                }
                _ => {}
            }
            // Identify opposite directions on a half circle. If two
            // directions pass the cross-product threshold, the directions
            // between them along the shorter arc are connected as well.
            // Test adjacent pairs including the wrap at the horizontal.
            let mut ids = node.incident.clone();
            let horizontal = |i: usize| {
                let [x, y] = self.edges[i].direction;
                if y < 0. || y == 0. && x < 0. { -x } else { x }
            };
            ids.sort_unstable_by(|&a, &b| horizontal(a).total_cmp(&horizontal(b)));
            for pair in ids.windows(2) {
                merge(&mut sets, pair[0], pair[1]);
            }
            merge(&mut sets, ids[0], ids[ids.len() - 1]);
        }
        sets.finish()
    }
}
