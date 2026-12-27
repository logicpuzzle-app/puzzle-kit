//! Checks for two different notions of equal shape. Chocolate halves may
//! turn or flip. Neighbouring cities must keep the same orientation.
use super::*;

impl BoardParts<'_> {
    pub(super) fn chocolate(&self, checks: &mut Checks, gray: &[bool]) -> Option<()> {
        let g = self.g;
        // One flood fill for the board. Crossing a room boundary is forbidden
        // even if the neighbouring square is the same colour.
        let parts = groups(&g.adj, g.all(), |i, j| {
            self.owner[i] == self.owner[j] && gray[i] == gray[j]
        });
        let mut halves = vec![[None; 2]; self.rooms.len()];
        let mut broken = vec![false; self.rooms.len()];
        for part in &parts {
            let i = part[0];
            let owner = self.owner[i]?;
            if halves[owner][usize::from(gray[i])]
                .replace(part.as_slice())
                .is_some()
            {
                broken[owner] = true;
            }
        }
        checks.check("divideHalves", || {
            halves.iter().enumerate().find_map(|(n, pair)| {
                (broken[n] || pair.contains(&None)).then(|| self.rooms[n].clone())
            })
        });
        checks.check("divideTwins", || {
            halves.iter().enumerate().find_map(|(n, pair)| {
                let [Some(white), Some(dark)] = pair else {
                    return None;
                };
                (!broken[n] && (white.len() != dark.len() || g.shape(white) != g.shape(dark)))
                    .then(|| self.rooms[n].clone())
            })
        });
        checks.check("divideHalfArea", || {
            self.rooms.iter().find_map(|room| {
                let dark = room.iter().filter(|&&i| gray[i]).count();
                room.iter().find_map(|&i| {
                    let count = if gray[i] { dark } else { room.len() - dark };
                    self.values[i]
                        .filter(|&n| n != UNKNOWN && n != count as i64)
                        .map(|_| vec![i])
                })
            })
        });
        Some(())
    }

    pub(super) fn cities(
        &self,
        checks: &mut Checks,
        borders: &[Pair],
        walls: &BTreeSet<Pair>,
    ) -> Option<()> {
        let g = self.g;
        let pair = |i: usize, j: usize| [i.min(j), i.max(j)];
        let mut fixed = BTreeSet::new();
        for &[a, b] in borders {
            let side = pair(a, b);
            // Every province boundary is already among the checked walls.
            if !walls.contains(&side) || !fixed.insert(side) {
                return None;
            }
        }
        let provinces = groups(&g.adj, g.all(), |i, j| !fixed.contains(&pair(i, j)));
        let province = g.owners(&provinces)?;
        checks.check("divideProvince", || {
            borders
                .iter()
                .find(|&&[a, b]| province[a] == province[b])
                .copied()
                .map(Vec::from)
        });
        checks.check("divideCities", || {
            provinces.iter().find_map(|p| {
                let mut labels = p.iter().filter_map(|&i| self.values[i]);
                let limit = labels.next()?;
                if labels.next().is_some() {
                    return Some(p.clone());
                }
                let count = p
                    .iter()
                    .map(|&i| self.owner[i])
                    .collect::<BTreeSet<_>>()
                    .len();
                (limit != UNKNOWN && limit != count as i64).then(|| p.clone())
            })
        });
        checks.check("divideNeighbour", || {
            // Intern translated outlines once. A common side works across a
            // province boundary too. A corner contact never suffices.
            let mut outlines = BTreeMap::new();
            let shapes: Vec<_> = self
                .rooms
                .iter()
                .enumerate()
                .map(|(i, room)| *outlines.entry(g.offsets(room)).or_insert(i))
                .collect();
            self.rooms.iter().enumerate().find_map(|(n, room)| {
                let found = room.iter().any(|&i| {
                    g.adj[i]
                        .iter()
                        .any(|&j| self.owner[j].is_some_and(|m| n != m && shapes[n] == shapes[m]))
                });
                (!found).then(|| room.clone())
            })
        });
        Some(())
    }
}
