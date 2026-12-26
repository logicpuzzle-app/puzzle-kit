//! Checks on a supplied number grid. Cells are local indexes, not IDs.
//! The input describes the printed marks separately from the player's entries.
use super::*;
use std::collections::BTreeSet;

#[cfg(test)]
mod tests;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Input {
    given: Labels,
    entries: Labels,
    blocked: Cells,
    rooms: Option<Vec<Cells>>,
    // Top, right, bottom, left. Each side keeps its natural index direction.
    outside: Option<Vec<Option<usize>>>,
    // All horizontal neighbours, then all vertical neighbours, in row order.
    dots: Option<Vec<u8>>,
    checks: BTreeSet<String>,
}

struct Numbers<'a> {
    g: &'a Grid,
    values: Vec<Option<i64>>,
    blocked: Vec<bool>,
}

pub(super) fn evaluate(g: &Grid, report: &mut Report, input: Input) -> Option<()> {
    if g.len() != g.h * g.w {
        return None;
    }
    let blocked = g.marked(&input.blocked)?;
    let given = g.lookup(&input.given)?;
    let mut values = g.lookup(&input.entries)?;
    for i in g.all() {
        if blocked[i] && (given[i].is_some() || values[i].is_some()) {
            return None;
        }
        if let Some(n) = given[i]
            && n != UNKNOWN
            && values[i].replace(n).is_some()
        {
            return None;
        }
        if values[i].is_some_and(|n| !(1..=1_048_576).contains(&n)) {
            return None;
        }
    }
    let p = Numbers { g, values, blocked };
    let mut c = Checks {
        report,
        selected: input.checks,
    };
    c.check("valueRequired", || {
        g.all()
            .find(|&i| given[i] == Some(UNKNOWN) && p.values[i].is_none())
            .map(|i| vec![i])
    });
    c.check("valueComplete", || {
        g.all()
            .find(|&i| !p.blocked[i] && p.values[i].is_none())
            .map(|i| vec![i])
    });
    c.check("valueConnected", || {
        let parts = g.components(g.all().filter(|&i| p.values[i].is_some()));
        (parts.len() != 1).then(|| parts.into_iter().flatten().collect())
    });
    c.check("valueNeighbours", || {
        p.first(|i, n| g.adj[i].iter().filter(|&&j| p.values[j].is_some()).count() != n as usize)
    });
    c.check("valueUnequal", || p.touching(|_, _, a, b| a == b));
    c.check("valueSeparate", || p.touching(|_, _, _, _| true));
    c.check("valueLatin", || p.first(|_, n| n as usize > g.h.max(g.w)));
    c.check("valueLineOnce", || {
        duplicates(g.lines().cloned(), &p.values)
    });
    c.check("valueSpacing", || p.spacing());
    c.check("valueDifferences", || {
        p.first(|i, n| {
            let mut sum = 0;
            for &j in &g.adj[i] {
                if !p.blocked[j] {
                    let Some(other) = p.values[j] else {
                        return false;
                    };
                    sum += (n - other).abs();
                }
            }
            n != sum
        })
    });
    if let Some(rooms) = input.rooms {
        p.rooms(&mut c, &rooms)?;
    }
    if let Some(outside) = input.outside {
        if g.h != g.w
            || outside.len() != 2 * (g.h + g.w)
            || outside.iter().flatten().any(|&n| n == 0 || n > g.w)
        {
            return None;
        }
        c.check("valueSkyline", || p.skyline(&outside));
    }
    if let Some(dots) = input.dots {
        if dots.len() != 2 * g.len() - g.h - g.w || dots.iter().any(|&n| n > 2) {
            return None;
        }
        c.check("valueDots", || p.dots(&dots));
    }
    c.selected.is_empty().then_some(())
}

impl Numbers<'_> {
    fn first(&self, bad: impl Fn(usize, i64) -> bool) -> Violation {
        self.g
            .all()
            .find(|&i| self.values[i].is_some_and(|n| bad(i, n)))
            .map(|i| vec![i])
    }

    fn touching(&self, bad: impl Fn(usize, usize, i64, i64) -> bool) -> Violation {
        self.g.all().find_map(|i| {
            let n = self.values[i]?;
            self.g.adj[i]
                .iter()
                .find(|&&j| self.values[j].is_some_and(|m| bad(i, j, n, m)))
                .map(|&j| vec![i, j])
        })
    }

    fn spacing(&self) -> Violation {
        for line in self.g.lines() {
            let mut last = BTreeMap::new();
            for (pos, &i) in line.iter().enumerate() {
                if let Some(n) = self.values[i]
                    && let Some((previous, j)) = last.insert(n, (pos, i))
                    && pos - previous <= n as usize
                {
                    return Some(vec![j, i]);
                }
            }
        }
        None
    }

    fn rooms(&self, c: &mut Checks<'_>, rooms: &[Cells]) -> Option<()> {
        let g = self.g;
        let owner = g.owners(rooms)?;
        if groups(&g.adj, g.all(), |i, j| owner[i] == owner[j]).len() != rooms.len() {
            return None;
        }
        c.check("valueRoomRange", || {
            self.first(|i, n| n as usize > rooms[owner[i]].len())
        });
        c.check("valueRoomOnce", || {
            duplicates(rooms.iter().cloned(), &self.values)
        });
        c.check("valueRoomSize", || {
            self.first(|i, n| n as usize != rooms[owner[i]].len())
        });
        c.check("valueRoomOne", || {
            rooms
                .iter()
                .find(|room| room.iter().filter(|&&i| self.values[i].is_some()).count() != 1)
                .cloned()
        });
        c.check("valueBorders", || {
            self.touching(|i, j, a, b| a == b && owner[i] != owner[j])
        });
        c.check("valueDistricts", || {
            let mut seen = BTreeMap::new();
            for cells in groups(
                &g.adj,
                g.all().filter(|&i| self.values[i].is_some()),
                |i, j| owner[i] == owner[j] && self.values[i] == self.values[j],
            ) {
                let i = cells[0];
                if let Some(other) = seen.insert((owner[i], self.values[i]), i) {
                    return Some(vec![other, i]);
                }
            }
            None
        });
        c.check("valueRanks", || {
            for room in rooms {
                let mut sizes = BTreeMap::new();
                for &i in room {
                    if let Some(n) = self.values[i] {
                        *sizes.entry(n).or_insert(0) += 1;
                    }
                }
                let mut previous = room.len() + 1;
                for (k, (n, count)) in sizes.into_iter().enumerate() {
                    if k + 1 != n as usize || count >= previous {
                        return Some(room.clone());
                    }
                    previous = count;
                }
            }
            None
        });
        Some(())
    }

    fn skyline(&self, outside: &[Option<usize>]) -> Violation {
        let g = self.g;
        for (side, lines) in [&g.cols, &g.rows, &g.cols, &g.rows].into_iter().enumerate() {
            for (offset, line) in lines.iter().enumerate() {
                let Some(expected) = outside[side * g.w + offset] else {
                    continue;
                };
                if line.iter().any(|&i| self.values[i].is_none()) {
                    continue;
                }
                let mut max = 0;
                let mut visible = 0;
                for k in 0..line.len() {
                    let i = line[if side == 0 || side == 3 {
                        k
                    } else {
                        line.len() - k - 1
                    }];
                    let n = self.values[i]?;
                    if n > max {
                        visible += 1;
                        max = n;
                    }
                }
                if visible != expected {
                    return Some(line.clone());
                }
            }
        }
        None
    }

    fn dots(&self, dots: &[u8]) -> Violation {
        let g = self.g;
        let across = g
            .rows
            .iter()
            .flat_map(|row| row.windows(2).map(|p| (p[0], p[1])));
        let down = g
            .rows
            .windows(2)
            .flat_map(|rows| rows[0].iter().copied().zip(rows[1].iter().copied()));
        for ((i, j), &mark) in across.chain(down).zip(dots) {
            let (Some(a), Some(b)) = (self.values[i], self.values[j]) else {
                continue;
            };
            let consecutive = (a - b).abs() == 1;
            let double = a == b * 2 || b == a * 2;
            if match mark {
                1 => !consecutive,
                2 => !double,
                _ => consecutive || double,
            } {
                return Some(vec![i, j]);
            }
        }
        None
    }
}
