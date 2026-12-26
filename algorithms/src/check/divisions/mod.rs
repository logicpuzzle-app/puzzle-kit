//! Check an existing partition, using the shared room splitter. An internal
//! stroke never creates a room by itself. No missing wall is inferred.
use super::*;
use crate::regions::{self, Pair};
use std::collections::BTreeSet;

mod pieces;

#[cfg(test)]
mod tests;

#[derive(Deserialize, Default)]
#[serde(deny_unknown_fields)]
pub(super) struct Input {
    borders: Vec<Pair>,
    #[serde(default)]
    unused: Cells,
    #[serde(default)]
    labels: Labels,
    #[serde(default)]
    arrows: Vec<(usize, u8)>,
    // Up, right, down, left around the printed center. UNKNOWN is unrestricted.
    #[serde(default)]
    compass: Vec<(usize, [i64; 4])>,
    #[serde(default)]
    lengths: Vec<(usize, Vec<i64>)>,
    checks: BTreeSet<String>,
}

struct BoardParts<'a> {
    g: &'a Grid,
    rooms: Vec<Cells>,
    owner: Vec<Option<usize>>,
    values: Vec<Option<i64>>,
}

pub(super) fn evaluate(g: &Grid, report: &mut Report, input: Input) -> Option<()> {
    if g.len() != g.h * g.w {
        return None;
    }
    let skip = g.marked(&input.unused)?;
    let values = g.lookup(&input.labels)?;
    let arrows = g.lookup(&input.arrows)?;
    let compass = g.lookup(&input.compass)?;
    let lists: Vec<_> = input
        .lengths
        .iter()
        .map(|(i, ns)| (*i, ns.as_slice()))
        .collect();
    let lengths = g.lookup(&lists)?;
    for i in g.all() {
        if [
            skip[i],
            values[i].is_some(),
            arrows[i].is_some(),
            compass[i].is_some(),
            lengths[i].is_some(),
        ]
        .into_iter()
        .filter(|&x| x)
        .count()
            > 1
            || values[i].is_some_and(|n| !(UNKNOWN..=1_048_576).contains(&n))
            || lengths[i].is_some_and(|ns| {
                !(1..=9).contains(&ns.len())
                    || ns.iter().any(|&n| n != UNKNOWN && !(1..=9).contains(&n))
            })
            || arrows[i].is_some_and(|a| !(1..=4).contains(&a))
            || compass[i].is_some_and(|a| a.iter().any(|n| !(UNKNOWN..=1_048_576).contains(n)))
        {
            return None;
        }
    }
    // Use the actual adjacency of this request. Slots can be permuted even
    // when every position is present. Each unoriented side occurs only once.
    let mut walls = BTreeSet::new();
    for &[a, b] in &input.borders {
        if !g.adj.get(a)?.contains(&b) || skip[a] || skip[b] || !walls.insert([a.min(b), a.max(b)])
        {
            return None;
        }
    }
    let mut pairs = Vec::new();
    let mut cuts = Vec::new();
    for i in g.all() {
        for &j in &g.adj[i] {
            if j > i {
                pairs.push([i, j]);
                cuts.push(u8::from(walls.contains(&[i, j])));
            }
        }
    }
    let split = regions::split(g.len(), &pairs, &cuts, &skip)?;
    let owner: Vec<_> = split
        .labels
        .into_iter()
        .map(|n| usize::try_from(n).ok())
        .collect();
    let board = BoardParts {
        g,
        owner,
        rooms: split.rooms,
        values,
    };
    let mut c = Checks {
        report,
        selected: input.checks,
    };
    c.check("divideBorders", || {
        if board.rooms.is_empty() {
            return Some(input.unused);
        }
        input
            .borders
            .into_iter()
            .find(|&[a, b]| board.owner[a] == board.owner[b])
            .map(Vec::from)
    });
    for (key, n) in [("divideThree", 3), ("divideFour", 4), ("divideFive", 5)] {
        c.check(key, || board.first(|room| room.len() != n));
    }
    c.check("divideSides", || {
        input.labels.iter().find_map(|&(i, n)| {
            let inside = g.adj[i]
                .iter()
                .filter(|&&j| board.owner[j] == board.owner[i])
                .count();
            (n != UNKNOWN && n != (4 - inside) as i64).then(|| vec![i])
        })
    });
    c.check("divideHetero", || board.heteromino());
    c.check("divideBetween", || board.first(|room| !board.between(room)));
    c.check("divideCross", || board.crossing());
    c.check("divideMat", || {
        board.first(|room| {
            let [a, b, c, d] = g.bounds(room);
            room.len() > 4 || (a != c && b != d)
        })
    });
    c.check("divideLength", || {
        board.first(|room| {
            let mut clues = room.iter().filter_map(|&i| board.values[i]);
            clues
                .next()
                .is_some_and(|n| n != UNKNOWN && n != room.len() as i64)
                || clues.next().is_some()
        })
    });
    c.check("divideTouch", || {
        board.touching(|a, b| board.rooms[a].len() == board.rooms[b].len())
    });
    c.check("divideSquare", || {
        board.first(|room| {
            let [a, b, c, d] = g.bounds(room);
            c - a != d - b || !g.rectangular(room)
        })
    });
    c.check("divideSideLength", || {
        board.first(|room| {
            let [top, _, bottom, _] = g.bounds(room);
            room.iter()
                .filter_map(|&i| board.values[i])
                .any(|n| n != UNKNOWN && n != (bottom - top + 1) as i64)
        })
    });
    c.check("divideLetter", || board.letters());
    c.check("divideNonRect", || board.first(|room| g.rectangular(room)));
    if ["divideMark", "divideCongruent", "divideBlock"]
        .iter()
        .any(|name| c.selected.contains(*name))
    {
        board.marked_rooms(&mut c)?;
    }
    c.check("divideElbow", || {
        board.first(|room| board.elbow(room).is_none())
    });
    c.check("divideCorner", || {
        board.first(|room| {
            let Some(pivot) = board.elbow(room) else {
                return false;
            };
            room.iter().any(|&i| {
                board.values[i]
                    .is_some_and(|n| i != pivot || n != UNKNOWN && n != room.len() as i64)
            })
        })
    });
    c.check("divideArrow", || {
        input.arrows.into_iter().find_map(|(i, dir)| {
            let mut adj = g.adj[i]
                .iter()
                .copied()
                .filter(|&j| board.owner[i] == board.owner[j]);
            let target = g.step(i, DIRS[usize::from(dir) - 1]);
            (target.is_none() || adj.next() != target || adj.next().is_some()).then(|| vec![i])
        })
    });
    c.check("divideCompass", || {
        board.first(|room| {
            let mut clues = room
                .iter()
                .filter_map(|&i| compass[i].map(|values| (i, values)));
            let Some((center, sides)) = clues.next() else {
                return true;
            };
            if clues.next().is_some() {
                return true;
            }
            let (y, x) = g.pos[center];
            let mut counts = [0; 4];
            for &j in room {
                let (r, col) = g.pos[j];
                // A diagonal cell contributes to two sides, not just one.
                for (n, test) in counts.iter_mut().zip([r < y, col > x, r > y, col < x]) {
                    *n += i64::from(test);
                }
            }
            sides
                .into_iter()
                .zip(counts)
                .any(|(expect, actual)| expect != UNKNOWN && expect != actual)
        })
    });
    board.check_pieces(&mut c, &lengths);
    c.selected.is_empty().then_some(())
}

impl BoardParts<'_> {
    fn first(&self, bad: impl Fn(&[usize]) -> bool) -> Violation {
        self.rooms.iter().find(|room| bad(room)).cloned()
    }

    fn between(&self, room: &[usize]) -> bool {
        let mut labels = room.iter().filter_map(|&i| self.values[i]);
        let (Some(a), Some(b), None) = (labels.next(), labels.next(), labels.next()) else {
            return false;
        };
        let size = room.len() as i64;
        // The two printed clues already require at least two cells. A
        // question mark can be either bound. Equality is always excluded.
        if a == UNKNOWN || b == UNKNOWN {
            a != size && b != size
        } else {
            a.min(b) < size && size < a.max(b)
        }
    }

    fn crossing(&self) -> Violation {
        self.g.all().find_map(|i| {
            let (y, x) = self.g.pos[i];
            let cells = [
                i,
                self.g.at(y, x + 1)?,
                self.g.at(y + 1, x + 1)?,
                self.g.at(y + 1, x)?,
            ];
            (0..4)
                .all(|k| self.owner[cells[k]] != self.owner[cells[(k + 1) % 4]])
                .then(|| cells.to_vec())
        })
    }

    fn touching(&self, bad: impl Fn(usize, usize) -> bool) -> Violation {
        self.g.all().find_map(|i| {
            let a = self.owner[i]?;
            self.g.adj[i].iter().find_map(|&j| {
                let b = self.owner[j]?;
                (a < b && bad(a, b)).then(|| [self.rooms[a].as_slice(), &self.rooms[b]].concat())
            })
        })
    }

    fn heteromino(&self) -> Violation {
        let pieces: Vec<_> = self
            .rooms
            .iter()
            .map(|room| (room.len() == 3).then(|| self.g.offsets(room)))
            .collect();
        self.touching(|a, b| pieces[a].is_some() && pieces[a] == pieces[b])
    }

    /// A question mark still occupies a room. Only known signs take part
    /// in the shape and 2 by 2 restrictions.
    fn marked_rooms(&self, checks: &mut Checks) -> Option<()> {
        if self
            .values
            .iter()
            .flatten()
            .any(|&n| n != UNKNOWN && !(1..=4).contains(&n))
        {
            return None;
        }
        let signs: Vec<_> = self
            .rooms
            .iter()
            .map(|room| {
                let mut labels = room.iter().filter_map(|&i| self.values[i]);
                let n = labels.next()?;
                labels.next().is_none().then_some(n)
            })
            .collect();
        checks.check("divideMark", || {
            signs
                .iter()
                .position(Option::is_none)
                .map(|i| self.rooms[i].clone())
        });
        checks.check("divideCongruent", || {
            let mut known = BTreeMap::new();
            for (room, &sign) in self.rooms.iter().zip(&signs) {
                if let Some(n) = sign
                    && n != UNKNOWN
                    && let Some(other) = known.insert((n, self.g.shape(room)), room.as_slice())
                {
                    return Some([other, room.as_slice()].concat());
                }
            }
            None
        });
        checks.check("divideBlock", || {
            let sign = |i: usize| signs[self.owner[i]?].filter(|&n| n != UNKNOWN);
            self.g.all().find_map(|i| {
                let n = sign(i)?;
                let (r, c) = self.g.pos[i];
                let square = [
                    i,
                    self.g.at(r, c + 1)?,
                    self.g.at(r + 1, c)?,
                    self.g.at(r + 1, c + 1)?,
                ];
                square
                    .iter()
                    .all(|&j| sign(j) == Some(n))
                    .then(|| square.to_vec())
            })
        });
        Some(())
    }

    fn letters(&self) -> Violation {
        let mut by_letter = BTreeMap::new();
        let mut by_outline = BTreeMap::new();
        for room in &self.rooms {
            let mut marks = room
                .iter()
                .filter_map(|&i| self.values[i].map(|letter| (i, letter)));
            let (Some((anchor, letter)), None) = (marks.next(), marks.next()) else {
                return Some(room.clone());
            };
            let (y, x) = self.g.pos[anchor];
            let [top, left, _, _] = self.g.bounds(room);
            let signature = (y - top, x - left, self.g.offsets(room));
            if let Some((other, first)) =
                by_letter.insert(letter, (signature.clone(), room.as_slice()))
            {
                if other != signature {
                    return Some([first, room.as_slice()].concat());
                }
            } else if let Some(first) = by_outline.insert(self.g.shape(room), room.as_slice()) {
                return Some([first, room.as_slice()].concat());
            }
        }
        None
    }

    fn elbow(&self, room: &[usize]) -> Option<usize> {
        let [top, left, bottom, right] = self.g.bounds(room);
        if top == bottom || left == right || room.len() != bottom - top + right - left + 1 {
            return None;
        }
        for r in [top, bottom] {
            for c in [left, right] {
                if room
                    .iter()
                    .all(|&i| self.g.pos[i].0 == r || self.g.pos[i].1 == c)
                {
                    return self.g.at(r, c);
                }
            }
        }
        None
    }
}
