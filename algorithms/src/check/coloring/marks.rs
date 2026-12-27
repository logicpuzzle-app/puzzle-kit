//! Fixed point clues and directions on a submitted shading.
use super::*;
use std::cmp::Ordering;

#[derive(Deserialize, Clone, Copy)]
#[serde(rename_all = "camelCase")]
pub(super) enum Dot {
    One,
    White,
    Gray,
    Black,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Directions {
    pub(super) star: Option<usize>,
    // Cell, cardinal direction (0 for a question mark), given count or -1.
    pub(super) entries: Vec<(usize, u8, i64)>,
}

impl Colors<'_> {
    // Coordinates in the doubled lattice alternate between centers and
    // the spaces between them. The outer frame is not a valid point clue.
    pub(super) fn points(
        &self,
        checks: &mut Checks,
        dots: Vec<(usize, usize, Dot)>,
        allow_gray_cell: bool,
    ) -> Option<()> {
        let mut seen = BTreeSet::new();
        let mut first = None;
        let one = dots
            .first()
            .map(|d| matches!(d.2, Dot::One))
            .unwrap_or_else(|| checks.selected.contains("fillOneDot"));
        for (y, x, dot) in dots {
            if y >= 2 * self.g.h - 1
                || x >= 2 * self.g.w - 1
                || !seen.insert((y, x))
                || one != matches!(dot, Dot::One)
            {
                return None;
            }
            let mut cells = Vec::with_capacity(4);
            for r in y / 2..=y.div_ceil(2) {
                for c in x / 2..=x.div_ceil(2) {
                    cells.push(self.g.at(r, c)?);
                }
            }
            let n = cells.iter().filter(|&&i| self.dark[i]).count();
            let cmp = (2 * n).cmp(&cells.len());
            let ok = match dot {
                Dot::One => n == 1,
                Dot::White => cmp == Ordering::Less,
                Dot::Gray if !allow_gray_cell && cells.len() == 1 => return None,
                Dot::Gray => cmp == Ordering::Equal,
                Dot::Black => cmp == Ordering::Greater,
            };
            if !ok && first.is_none() {
                first = Some(cells);
            }
        }
        checks.check(if one { "fillOneDot" } else { "fillChainTone" }, || first);
        Some(())
    }

    pub(super) fn no_three(&self) -> Violation {
        for line in self.g.lines() {
            let dark = line
                .iter()
                .copied()
                .filter(|&i| self.dark[i])
                .collect::<Cells>();
            for three in dark.windows(3) {
                let [a, b, c] = [three[0], three[1], three[2]].map(|i| self.g.pos[i]);
                if a.0 + c.0 == 2 * b.0 && a.1 + c.1 == 2 * b.1 {
                    return Some(three.to_vec());
                }
            }
        }
        None
    }

    pub(super) fn directions(&self, checks: &mut Checks, input: Directions) -> Option<()> {
        let mut seen = vec![false; self.g.len()];
        for &(i, dir, n) in &input.entries {
            if std::mem::replace(seen.get_mut(i)?, true)
                || dir > 4
                || n < UNKNOWN
                || (n != UNKNOWN && (dir == 0 || input.star.is_some()))
            {
                return None;
            }
        }
        if let Some(star) = input.star {
            if star >= self.g.len() {
                return None;
            }
            checks.check("fillGuide", || self.guide(star, &input.entries));
        } else {
            checks.check("fillArrowWhite", || {
                self.arrow_counts(&input.entries, false)
            });
            checks.check("fillArrowShade", || self.arrow_counts(&input.entries, true));
        }
        Some(())
    }

    fn arrow_counts(&self, entries: &[(usize, u8, i64)], may_shade: bool) -> Violation {
        let counts = paths::ray_counts(self.g, &self.dark);
        entries.iter().find_map(|&(i, dir, n)| {
            if self.dark[i] {
                return (!may_shade).then(|| vec![i]);
            }
            if n == UNKNOWN {
                return None;
            }
            // Wire directions are up, down, left, right. The prefix counts
            // are stored by row (left, right) and column (up, down).
            let slot = [2, 3, 0, 1][usize::from(dir) - 1];
            (counts[i][slot] != n).then(|| vec![i])
        })
    }

    // Orient the white edges on the submitted board. Neither this nor
    // the two consumers below choose colors for any cell.
    fn white_parents(&self, root: usize) -> Vec<Option<usize>> {
        let mut parent = vec![None; self.g.len()];
        parent[root] = Some(root);
        let mut stack = vec![root];
        while let Some(i) = stack.pop() {
            for &j in &self.g.adj[i] {
                if !self.dark[j] && parent[j].is_none() {
                    parent[j] = Some(i);
                    stack.push(j);
                }
            }
        }
        parent
    }

    pub(super) fn maze_marks(&self) -> Violation {
        let (mut start, mut goal) = (None, None);
        for (i, &label) in self.labels.iter().enumerate() {
            let Some(value) = label else {
                continue;
            };
            // 1 = S, 2 = G, 3 = circle, 4 = triangle. The local print
            // format additionally permits both endpoints in one cell.
            if !(1..=5).contains(&value) || self.dark[i] {
                return Some(vec![i]);
            }
            if matches!(value, 1 | 5)
                && let Some(previous) = start.replace(i)
            {
                return Some(vec![previous, i]);
            }
            if matches!(value, 2 | 5)
                && let Some(previous) = goal.replace(i)
            {
                return Some(vec![previous, i]);
            }
        }
        let (Some(start), Some(goal)) = (start, goal) else {
            return Some(vec![]);
        };
        // The separate white connectivity and acyclicity checks identify
        // bad components. Never choose an arbitrary route through a cycle.
        if self.white.len() != 1 || !self.white_tree(&self.white[0]) {
            return None;
        }
        let parent = self.white_parents(goal);
        let mut path = vec![false; self.g.len()];
        let mut current = start;
        path[goal] = true;
        while current != goal {
            path[current] = true;
            let Some(next) = parent[current] else {
                return Some(vec![start, goal]);
            };
            current = next;
        }
        self.labels.iter().enumerate().find_map(|(i, &v)| {
            ((v == Some(3) && !path[i]) || (v == Some(4) && path[i])).then(|| vec![i])
        })
    }

    fn guide(&self, star: usize, entries: &[(usize, u8, i64)]) -> Violation {
        if self.dark[star] {
            return Some(vec![star]);
        }
        let parent = self.white_parents(star);
        entries.iter().find_map(|&(i, dir, _)| {
            let valid = parent[i].is_some()
                && (i == star
                    || dir == 0
                    || self.g.step(i, DIRS[usize::from(dir) - 1]) == parent[i]);
            (!valid).then(|| vec![i])
        })
    }
}
