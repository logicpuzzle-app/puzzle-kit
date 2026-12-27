//! Checks on a supplied number grid. Cells are local indexes, not IDs.
//! The input describes the printed marks separately from the player's entries.
use super::*;
use std::collections::BTreeSet;
mod perimeter;
mod sums;
use perimeter::Rim;

#[cfg(test)]
mod tests;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Input {
    given: Labels,
    entries: Labels,
    #[serde(default)]
    signs: bool,
    #[serde(default)]
    arrows: bool,
    blocked: Cells,
    rooms: Option<Vec<Cells>>,
    // Top, right, bottom, left. Each side keeps its natural index direction.
    outside: Option<Vec<Option<usize>>>,
    rim: Option<Rim>,
    sums: Option<sums::Clues>,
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
    if (input.signs || input.arrows)
        && (input.signs && input.arrows
            || input.rooms.is_none()
            || !input.blocked.is_empty()
            || input.outside.is_some()
            || input.dots.is_some()
            || input.rim.is_some())
    {
        return None;
    }
    if input.sums.is_some()
        && (input.signs
            || input.arrows
            || input.rooms.is_some()
            || input.rim.is_some()
            || input.outside.is_some()
            || input.dots.is_some()
            || input.given.iter().any(|&(_, n)| n == UNKNOWN))
    {
        return None;
    }
    let blocked = g.marked(&input.blocked)?;
    let given = g.lookup(&input.given)?;
    let mut values = g.lookup(&input.entries)?;
    for i in g.all() {
        if blocked[i] && (given[i].is_some() || values[i].is_some()) {
            return None;
        }
        if input.signs
            && (given[i].is_some_and(|n| n != UNKNOWN && !(1..=3).contains(&n))
                || values[i].is_some_and(|n| !(1..=3).contains(&n)))
        {
            return None;
        }
        if input.arrows
            && (given[i].is_some_and(|n| n != UNKNOWN && !(1..=5).contains(&n))
                || values[i].is_some_and(|n| !(1..=4).contains(&n)))
        {
            return None;
        }
        if let Some(n) = given[i]
            && (input.signs || n != UNKNOWN)
            && values[i].replace(n).is_some()
        {
            return None;
        }
        if !input.signs && values[i].is_some_and(|n| !(1..=1_048_576).contains(&n)) {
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
        p.rooms(&mut c, &rooms, input.signs, input.arrows)?;
    }
    if let Some(sums) = input.sums {
        p.run_sums(&mut c, sums)?;
    }
    if let Some(outside) = input.outside {
        p.perimeter(&mut c, input.rim.unwrap_or_default(), &outside)?;
    } else if input.rim.is_some() {
        return None;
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

    /// Tontonbeya: ordinary marks form one patch per sign and room, but
    /// separate question-mark patches in the same room are allowed.
    fn signs(&self, c: &mut Checks<'_>, rooms: &[Cells], owner: &[usize]) {
        let values = &self.values;
        let patches = groups(
            &self.g.adj,
            self.g.all().filter(|&i| values[i].is_some()),
            |i, j| owner[i] == owner[j] && values[i] == values[j],
        );
        c.check("valueSignGroup", || {
            let mut seen = BTreeMap::new();
            for cells in &patches {
                let i = cells[0];
                if values[i] != Some(UNKNOWN)
                    && let Some(other) = seen.insert((owner[i], values[i]), i)
                {
                    return Some(vec![other, i]);
                }
            }
            None
        });
        c.check("valueSignSize", || {
            rooms
                .iter()
                .find(|room| {
                    let mut counts = [0; 3];
                    for &i in *room {
                        if let Some(n @ 1..=3) = values[i] {
                            counts[n as usize - 1] += 1;
                        }
                    }
                    let mut sizes = counts.into_iter().filter(|&n| n > 0);
                    sizes.next().is_some_and(|size| sizes.any(|n| n != size))
                })
                .cloned()
        });
        c.check("valueSignPair", || {
            let mut patch_of = vec![0; self.g.len()];
            for (index, patch) in patches.iter().enumerate() {
                for &i in patch {
                    patch_of[i] = index;
                }
            }
            for cells in &patches {
                let mut partner = None;
                for &i in cells {
                    for &j in &self.g.adj[i] {
                        if owner[i] != owner[j] && values[i] == values[j] {
                            // Multiple contacts with the same partner count once.
                            let key = if values[i] == Some(UNKNOWN) {
                                owner[j]
                            } else {
                                patch_of[j]
                            };
                            if partner.replace(key).is_some_and(|other| other != key) {
                                return Some(cells.clone());
                            }
                        }
                    }
                }
                if partner.is_none() {
                    return Some(cells.clone());
                }
            }
            None
        });
    }

    // Each supplied arrow has one successor. Follow it until it reaches
    // a goal, a known suffix, an unfinished cell or the current chain.
    // Completion is checked separately. No directions are inferred.
    fn goal_routes(&self) -> Violation {
        let mut done = vec![false; self.g.len()];
        let mut position = vec![None; self.g.len()];
        let mut chain = Vec::new();
        for i in self.g.all() {
            if done[i] {
                continue;
            }
            let mut here = i;
            while !done[here] {
                if let Some(at) = position[here] {
                    return Some(chain[at..].to_vec());
                }
                position[here] = Some(chain.len());
                chain.push(here);
                match self.values[here] {
                    None | Some(5) => break,
                    Some(n) => {
                        let Some(next) = self.g.step(here, DIRS[n as usize - 1]) else {
                            return Some(vec![here]);
                        };
                        here = next;
                    }
                }
            }
            for cell in chain.drain(..) {
                done[cell] = true;
            }
        }
        None
    }

    fn room_directions(&self, rooms: &[Cells]) -> Violation {
        for room in rooms {
            let mut slots = [None; 4];
            for &i in room {
                if let Some(n @ 1..=4) = self.values[i]
                    && let Some(other) = slots[n as usize - 1].replace(i)
                {
                    return Some(vec![other, i]);
                }
            }
        }
        None
    }

    fn rooms(&self, c: &mut Checks<'_>, rooms: &[Cells], signs: bool, arrows: bool) -> Option<()> {
        let g = self.g;
        let owner = g.owners(rooms)?;
        if groups(&g.adj, g.all(), |i, j| owner[i] == owner[j]).len() != rooms.len() {
            return None;
        }
        if arrows {
            c.check("valueRoomDirections", || self.room_directions(rooms));
            c.check("valueGoal", || self.goal_routes());
            return Some(());
        }
        if signs {
            self.signs(c, rooms, &owner);
            return Some(());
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
