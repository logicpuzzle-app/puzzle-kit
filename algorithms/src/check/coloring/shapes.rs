use super::*;

type Shape = Vec<(usize, usize)>;

/// Compare by geometry alone. For each symmetry translate the bounding
/// box to the origin and compare the resulting set of occupied offsets.
fn shape(g: &Grid, cells: &[usize]) -> Shape {
    let [top, left, bottom, right] = g.bounds(cells);
    (0..8)
        .map(|op| {
            let mut offsets = cells
                .iter()
                .map(|&i| {
                    let (r, c) = g.pos[i];
                    let y = if op & 1 != 0 { bottom - r } else { r - top };
                    let x = if op & 2 != 0 { right - c } else { c - left };
                    if op & 4 == 0 { (x, y) } else { (y, x) }
                })
                .collect::<Shape>();
            offsets.sort_unstable();
            offsets
        })
        .min()
        .unwrap_or_default()
}

impl Colors<'_> {
    pub(super) fn non_square(&self, groups: &[Cells]) -> Violation {
        groups
            .iter()
            .find(|cells| {
                let [top, left, bottom, right] = self.g.bounds(cells);
                bottom - top != right - left || !self.g.rectangular(cells)
            })
            .cloned()
    }

    pub(super) fn one_area_label(&self, groups: &[Cells]) -> Violation {
        groups
            .iter()
            .find(|cells| {
                let mut clues = cells.iter().filter_map(|&i| self.labels[i]);
                !matches!(clues.next(), Some(n) if n == UNKNOWN || n == cells.len() as i64)
                    || clues.next().is_some()
            })
            .cloned()
    }

    // Compare only pieces that actually touch at a corner. Equal pieces
    // separated by a different tetromino in the same chain are allowed.
    fn touching_shapes(&self) -> Violation {
        let mut owner = vec![None; self.g.len()];
        let mut shapes = Vec::with_capacity(self.black.len());
        for (k, piece) in self.black.iter().enumerate() {
            for &i in piece {
                owner[i] = Some(k);
            }
            shapes.push(shape(self.g, piece));
        }
        for (k, piece) in self.black.iter().enumerate() {
            for &i in piece {
                for neighbor in self.neighbors(i, false, true) {
                    let other = owner[neighbor]?;
                    if other != k && shapes[k] == shapes[other] {
                        return Some([piece.as_slice(), &self.black[other]].concat());
                    }
                }
            }
        }
        None
    }

    fn different_islands(&self) -> Violation {
        let mut owner = vec![None; self.g.len()];
        for (k, group) in self.black.iter().enumerate() {
            for &i in group {
                owner[i] = Some(k);
            }
        }
        for chain in self.diagonal_groups(true) {
            let pieces = chain
                .iter()
                .filter_map(|&i| owner[i])
                .collect::<BTreeSet<_>>();
            if pieces.len() < 2 {
                return Some(chain);
            }
            let mut seen = BTreeMap::new();
            for k in pieces {
                let piece = &self.black[k];
                if let Some(other) = seen.insert(shape(self.g, piece), piece) {
                    return Some([piece.as_slice(), other.as_slice()].concat());
                }
            }
        }
        None
    }

    fn letters(&self) -> Violation {
        let mut found = BTreeMap::new();
        for group in &self.white {
            let mut mark = None;
            for &i in group {
                if let Some(n) = self.labels[i].filter(|&n| n != UNKNOWN)
                    && mark.replace(n).is_some_and(|other| other != n)
                {
                    return Some(group.clone());
                }
            }
            let Some(n) = mark else {
                return Some(group.clone());
            };
            if let Some(other) = found.insert(n, group) {
                return Some([group.as_slice(), other.as_slice()].concat());
            }
        }
        None
    }

    fn statements(&self) -> Violation {
        self.g.all().find_map(|i| {
            let n = self.labels[i].filter(|&n| n != UNKNOWN)?;
            let mut cells = self.neighbors(i, true, true);
            let matches = cells.len() as i64 + i64::from(self.dark[i]) == n;
            if matches == self.dark[i] {
                cells.push(i);
                return Some(cells);
            }
            None
        })
    }

    pub(super) fn shape_checks(&self, checks: &mut Checks) {
        checks.check("fillFour", || {
            self.black.iter().find(|cells| cells.len() != 4).cloned()
        });
        checks.check("fillDifferentTouch", || self.touching_shapes());
        checks.check("fillBlackSquares", || self.non_square(&self.black));
        checks.check("fillPositiveTouch", || {
            self.g
                .all()
                .find(|&i| {
                    self.labels[i] == Some(UNKNOWN) && self.g.adj[i].iter().all(|&j| !self.dark[j])
                })
                .map(|i| vec![i])
        });
        checks.check("fillDarkArea", || self.one_area_label(&self.black));
        checks.check("fillDistinctChain", || self.different_islands());
        checks.check("fillLetters", || self.letters());
        checks.check("fillTruth", || self.statements());
        checks.check("fillShort", || {
            self.black.iter().find(|cells| cells.len() > 2).cloned()
        });
        checks.check("fillSingles", || {
            let singles = self
                .black
                .iter()
                .filter(|cells| cells.len() == 1)
                .map(|cells| cells[0])
                .collect::<BTreeSet<_>>();
            singles.iter().find_map(|&i| {
                self.neighbors(i, false, true)
                    .into_iter()
                    .find(|j| singles.contains(j))
                    .map(|j| vec![i, j])
            })
        });
        checks.check("fillWhiteEdge", || {
            self.white
                .iter()
                .find(|cells| cells.iter().all(|&i| self.g.adj[i].len() == 4))
                .cloned()
        });
    }

    pub(super) fn room_shapes(&self, r: &mut Checks, rooms: &[Cells], owner: &[usize]) {
        r.check("fillFourWhite", || {
            let pieces = groups(
                &self.g.adj,
                self.g.all().filter(|&i| !self.dark[i]),
                |a, b| owner[a] == owner[b],
            );
            let mut connected = vec![false; rooms.len()];
            for piece in pieces {
                let k = owner[piece[0]];
                if connected[k] || piece.len() != 4 {
                    return Some(rooms[k].clone());
                }
                connected[k] = true;
            }
            connected
                .iter()
                .position(|&done| !done)
                .map(|k| rooms[k].clone())
        });
        r.check("fillDifferentWhite", || {
            let pieces = rooms
                .iter()
                .map(|room| {
                    let cells = room
                        .iter()
                        .copied()
                        .filter(|&i| !self.dark[i])
                        .collect::<Cells>();
                    (cells.len() == 4).then(|| shape(self.g, &cells))
                })
                .collect::<Vec<_>>();
            self.g.all().filter(|&i| !self.dark[i]).find_map(|i| {
                self.g.adj[i].iter().find_map(|&j| {
                    let (a, b) = (owner[i], owner[j]);
                    (!self.dark[j] && a != b && pieces[a].is_some() && pieces[a] == pieces[b])
                        .then_some(vec![i, j])
                })
            })
        });
        r.check("fillRoomSeries", || {
            self.white
                .iter()
                .find(|cells| {
                    let members = cells.iter().map(|&i| owner[i]).collect::<BTreeSet<_>>();
                    let sizes = members
                        .iter()
                        .map(|&k| rooms[k].len())
                        .collect::<BTreeSet<_>>();
                    members.len() != sizes.len() || sizes.last() != Some(&members.len())
                })
                .cloned()
        });
        r.check("fillCityLabels", || {
            self.white
                .iter()
                .find(|cells| {
                    let largest = cells
                        .iter()
                        .map(|&i| rooms[owner[i]].len())
                        .max()
                        .unwrap_or(0);
                    cells.iter().any(|&i| {
                        self.labels[i].is_some_and(|n| n != UNKNOWN && n != largest as i64)
                    })
                })
                .cloned()
        });
    }
}
