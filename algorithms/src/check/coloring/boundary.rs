use super::*;
use std::collections::BinaryHeap;

#[derive(Deserialize, Default)]
#[serde(deny_unknown_fields)]
pub(super) struct Boundary {
    pub(super) quota: Option<usize>,
    // Row slots followed by column slots. A missing line and a printed zero are distinct.
    pub(super) totals: Option<Vec<Option<usize>>>,
    pub(super) runs: Option<Vec<Option<Vec<i64>>>>,
    pub(super) walls: Option<Vec<(usize, usize)>>,
}

/// Compare a submitted line with an ordered hint. After each token, a
/// true entry means that prefix of the observed runs matches the hint
/// so far. A star may retain the prefix or consume the next observed run.
fn matches_stream(hint: &[i64], found: &[i64]) -> bool {
    let mut matched = vec![false; found.len() + 1];
    matched[0] = true;
    for &token in hint {
        if token == -2 {
            for i in 1..matched.len() {
                matched[i] |= matched[i - 1];
            }
        } else {
            for i in (1..matched.len()).rev() {
                matched[i] = matched[i - 1] && (token == -1 || token == found[i - 1]);
            }
            matched[0] = false;
        }
    }
    matched[found.len()]
}

#[test]
fn a_star_can_match_zero_or_several_observed_runs_but_a_question_requires_one() {
    for (pattern, observed) in [
        (&[-2][..], &[][..]),
        (&[-2, 1, -2], &[3, 1, 4, 3]),
        (&[2, -2, 1], &[2, 1]),
        (&[2, -2, -1], &[2, 3, 1]),
        (&[-2, 2, 1], &[2, 2, 1]),
        (&[1, -2, -2, 1], &[1, 1]),
    ] {
        assert!(matches_stream(pattern, observed));
    }
    assert!(!matches_stream(&[-1], &[]));
    assert!(!matches_stream(&[-1], &[1, 2]));
    assert!(!matches_stream(&[2, -2, 1], &[1, 2]));
    assert!(!matches_stream(&[1, -1, 2], &[1, 2]));
    assert!(!matches_stream(&[-2, 2], &[2, 3]));
}

impl Colors<'_> {
    fn count(&self, cells: &[usize]) -> usize {
        cells.iter().filter(|&&i| self.dark[i]).count()
    }

    pub(super) fn boundary(
        &self,
        r: &mut Checks,
        input: Boundary,
        rooms: Option<&[Cells]>,
    ) -> Option<()> {
        let g = self.g;
        if let Some(q) = input.quota {
            if q == 0 || q > g.len() {
                return None;
            }
            r.check("fillLineQuota", || {
                g.lines().find(|line| self.count(line) != q).cloned()
            });
            if let Some(rooms) = rooms {
                r.check("fillRoomQuota", || {
                    rooms.iter().find(|room| self.count(room) != q).cloned()
                });
            }
            r.check("fillFixedArea", || {
                self.black.iter().find(|cells| cells.len() != q).cloned()
            });
        }
        if let Some(totals) = input.totals {
            if totals.len() != g.h + g.w
                || g.lines()
                    .zip(&totals)
                    .any(|(line, n)| n.is_some_and(|v| v > line.len()))
            {
                return None;
            }
            r.check("fillLineCount", || {
                g.lines()
                    .zip(totals)
                    .find_map(|(line, n)| (self.count(line) != n?).then(|| line.clone()))
            });
        }
        if let Some(runs) = input.runs {
            if runs.len() != g.h + g.w {
                return None;
            }
            if r.selected.contains("fillStreams") {
                for (line, hint) in g.lines().zip(&runs) {
                    if hint
                        .as_ref()
                        .is_some_and(|ns| !crate::clues::stream_fits(line.len(), ns))
                    {
                        return None;
                    }
                }
                r.check("fillStreams", || {
                    g.lines().zip(&runs).find_map(|(line, hint)| {
                        let hint = hint.as_ref()?;
                        let found = shade::runs(line.iter().map(|&i| self.dark[i]));
                        (!matches_stream(hint, &found)).then(|| line.clone())
                    })
                });
            }
            r.check("fillLooseRuns", || {
                g.lines().zip(runs).find_map(|(line, expected)| {
                    let mut expected = expected?;
                    let mut found = shade::runs(line.iter().map(|&i| self.dark[i]));
                    if expected == [0] {
                        expected.clear();
                    }
                    expected.sort_unstable();
                    found.sort_unstable();
                    (expected != found).then(|| line.clone())
                })
            });
        }
        if let Some(walls) = input.walls {
            let mut blocked = BTreeSet::new();
            for (i, j) in walls {
                if !g.adj.get(i)?.contains(&j) || !blocked.insert((i.min(j), i.max(j))) {
                    return None;
                }
            }
            r.check("fillWater", || self.water(&blocked));
        }
        Some(())
    }

    pub(super) fn placements(&self, r: &mut Checks) {
        r.check("fillApart", || {
            self.g
                .all()
                .filter(|&i| self.dark[i])
                .find_map(|i| self.neighbors(i, true, true).first().map(|&j| vec![i, j]))
        });
        r.check("fillSnake", || self.snake());
        r.check("fillCamps", || self.camps());
    }

    fn snake(&self) -> Violation {
        let g = self.g;
        let mut ends = vec![];
        for i in g.all() {
            if !self.dark[i] {
                if self.labels[i].is_some() {
                    return Some(vec![i]);
                }
                continue;
            }
            let neighbors = self.neighbors(i, true, false);
            match neighbors.len() {
                1 if self.labels[i].is_none_or(|v| v == 1) => ends.push(i),
                2 if self.labels[i].is_none_or(|v| v == 0) => (),
                _ => return Some(vec![i]),
            }
            for j in self.neighbors(i, false, true) {
                if !neighbors.iter().any(|k| g.adj[j].contains(k)) {
                    return Some(vec![i, j]);
                }
            }
        }
        (ends.len() != 2).then_some(ends)
    }

    fn camps(&self) -> Violation {
        let g = self.g;
        for i in g.all().filter(|&i| self.labels[i].is_some()) {
            if self.dark[i] || !(1..=2).contains(&self.count(&g.adj[i])) {
                return Some(vec![i]);
            }
        }
        // Non-touching tents leave each tree at most two incident tents.
        // Contract the two-tent trees to edges. A balanced component is a
        // tree with one single-tent clue or a single cycle with branches.
        // In either case every tent can be paired; no pairs need be chosen.
        groups(
            &g.adj,
            g.all()
                .filter(|&i| self.dark[i] || self.labels[i].is_some()),
            |i, j| self.dark[i] != self.dark[j],
        )
        .into_iter()
        .find(|cells| self.count(cells) * 2 != cells.len())
    }

    fn water(&self, walls: &BTreeSet<(usize, usize)>) -> Violation {
        // A dry cell is a witness against every water cell reachable without
        // going above that water cell. Keep the lowest possible ceiling
        // (largest row index) of a path to dry air, respecting individual walls.
        let g = self.g;
        let mut queue: BinaryHeap<_> = g
            .all()
            .filter(|&i| !self.dark[i])
            .map(|i| (g.pos[i].0, i, i))
            .collect();
        let mut seen = vec![false; g.len()];
        while let Some((ceiling, i, dry)) = queue.pop() {
            if std::mem::replace(&mut seen[i], true) {
                continue;
            }
            if self.dark[i] && ceiling == g.pos[i].0 {
                return Some(vec![i, dry]);
            }
            for &j in &g.adj[i] {
                if self.dark[j] && !seen[j] && !walls.contains(&(i.min(j), i.max(j))) {
                    queue.push((ceiling.min(g.pos[j].0), j, dry));
                }
            }
        }
        None
    }
}
