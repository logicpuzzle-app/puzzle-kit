//! Check a player's cell-center lines against the supplied room boundaries.
//! All positions, edges and symbols are local to this validation request.
use super::*;
use crate::regions::Pair;

mod diagonal;
mod rails;

#[cfg(test)]
mod tests;

#[derive(Deserialize, Default)]
#[serde(deny_unknown_fields)]
pub(in crate::check) struct Input {
    paths: Links,
    borders: Vec<Pair>,
    #[serde(default)]
    labels: Labels,
    #[serde(default)]
    unused: Cells,
    #[serde(default)]
    lengths: Vec<(usize, Vec<i64>)>,
    #[serde(default)]
    black: Cells,
    checks: BTreeSet<String>,
}

pub(super) fn side(i: usize, j: usize) -> Pair {
    [i.min(j), i.max(j)]
}

#[derive(Default)]
struct Visit {
    cells: usize,
    turns: usize,
    crossings: usize,
    black: usize,
    total: [usize; 2],
    taken: [usize; 2],
}

impl Visit {
    fn symbol(&self) -> Option<usize> {
        (0..2).find(|&k| {
            self.taken[k] > 0 && self.taken[k] == self.total[k] && self.taken[1 - k] == 0
        })
    }
}

pub(in crate::check) fn evaluate(g: &Grid, report: &mut Report, input: Input) -> Option<()> {
    if g.len() != g.h * g.w {
        return None;
    }
    let p = Lines::new(g, input.paths, false)?;
    let black = g.marked(&input.black)?;
    let skip = g.marked(&input.unused)?;
    let values = g.lookup(&input.labels)?;
    let symbols =
        input.checks.contains("roomLoopSymbols") || input.checks.contains("roomLoopAlternate");
    let mut walls = BTreeSet::new();
    for &[i, j] in &input.borders {
        if !g.adj.get(i)?.contains(&j) || !walls.insert(side(i, j)) {
            return None;
        }
    }
    let mut c = Checks {
        report,
        selected: input.checks,
    };
    c.check("roomLoopDegree", || p.first(|_, n| n != 0 && n != 2));
    c.check("roomLoopSingle", || {
        if p.active.is_empty() {
            Some(vec![])
        } else {
            p.groups.get(1).cloned()
        }
    });
    if c.selected.contains("railLengths") {
        if !input.labels.is_empty() || !input.black.is_empty() {
            return None;
        }
        c.check("roomLoopCover", || p.first(|i, n| (n == 0) != skip[i]));
        let error = rails::lengths(g, &p, &input.lengths, &skip, &walls)?;
        c.check("railLengths", || error);
        return c.selected.is_empty().then_some(());
    }
    if !input.lengths.is_empty() {
        return None;
    }
    if c.selected.contains("diagonalTurn") || c.selected.contains("diagonalRooms") {
        if !input.black.is_empty() || !input.unused.is_empty() {
            return None;
        }
        diagonal::check(g, &p, &mut c, &values, &walls)?;
        return c.selected.is_empty().then_some(());
    }
    // An unfinished border need not disconnect a room. Still count each
    // incident end of a line across it, even if both belong to that room.
    // Keep a total slot-to-owner map for diagnostics. A blocked cell is an
    // isolated slot and cannot connect two rooms or need visits of its own.
    let rooms = groups(&g.adj, g.all(), |i, j| {
        !skip[i] && !skip[j] && !walls.contains(&side(i, j))
    });
    let owner = g.owners(&rooms)?;
    let mut visits = Vec::with_capacity(rooms.len());
    for room in &rooms {
        let mut v = Visit::default();
        let mut has_label = false;
        for &i in room {
            if skip[i] && (black[i] || values[i].is_some()) {
                return None;
            }
            let active = !p.links[i].is_empty();
            if let Some(n) = values[i] {
                if symbols {
                    if !(1..=2).contains(&n) {
                        return None;
                    }
                    let k = (n - 1) as usize;
                    v.total[k] += 1;
                    v.taken[k] += usize::from(active);
                } else if !(UNKNOWN..=1_048_576).contains(&n)
                    || std::mem::replace(&mut has_label, true)
                {
                    return None;
                }
            }
            v.black += usize::from(black[i]);
            if active {
                v.cells += 1;
                v.turns += usize::from(p.links[i].len() == 2 && !p.straight(g, i));
                v.crossings += p.links[i]
                    .iter()
                    .filter(|&&(j, _)| walls.contains(&side(i, j)))
                    .count();
            }
        }
        visits.push(v);
    }
    let first = |invalid: fn(&Visit, usize) -> bool| {
        visits
            .iter()
            .zip(&rooms)
            .find(|(v, room)| !skip[room[0]] && invalid(v, room.len()))
            .map(|(_, room)| room.clone())
    };
    let quota = |count: fn(&Visit) -> usize| {
        input.labels.iter().find_map(|&(i, n)| {
            (n != UNKNOWN && count(&visits[owner[i]]) as i64 != n).then_some(vec![i])
        })
    };
    c.check("roomLoopCover", || {
        p.first(|i, n| (n == 0) != (skip[i] || black[i]))
    });
    c.check("roomLoopOnce", || {
        first(|v, _| v.cells == 0 || v.crossings > 2)
    });
    c.check("roomLoopTwice", || first(|v, _| v.crossings != 4));
    c.check("roomLoopCount", || quota(|v| v.cells));
    c.check("roomLoopTurns", || quota(|v| v.turns));
    c.check("roomLoopBlack", || quota(|v| v.black));
    c.check("roomLoopSide", || {
        input
            .borders
            .iter()
            .find(|&&[i, j]| p.links[i].is_empty() && p.links[j].is_empty())
            .copied()
            .map(Vec::from)
    });
    c.check("roomLoopSymbols", || first(|v, _| v.symbol().is_none()));
    c.check("roomLoopAlternate", || {
        input
            .borders
            .iter()
            .find(|&&[i, j]| {
                owner[i] != owner[j]
                    && p.links[i].contains(&(j, 1))
                    && visits[owner[i]].symbol() == visits[owner[j]].symbol()
            })
            .copied()
            .map(Vec::from)
    });
    c.check("roomLoopAll", || {
        first(|v, len| v.cells > 0 && (v.cells != len || v.crossings > 2))
    });
    c.check("roomLoopApart", || {
        input
            .borders
            .iter()
            .find(|&&[i, j]| {
                owner[i] != owner[j] && visits[owner[i]].cells == 0 && visits[owner[j]].cells == 0
            })
            .copied()
            .map(Vec::from)
    });
    c.check("roomLoopShade", || {
        input
            .black
            .iter()
            .find_map(|&i| g.adj[i].iter().find(|&&j| black[j]).map(|&j| vec![i, j]))
    });
    c.check("roomLoopRectangles", || strands(g, &p, Shape::Rectangles));
    c.selected.is_empty().then_some(())
}

#[derive(PartialEq, Eq)]
pub(super) enum Shape<'a> {
    Single,
    Multiple,
    Fire(&'a [Option<terrain::Bend>]),
    Rectangles,
}

// At a crossing the strand continues straight. At a double bend on fire,
// the interior of the loop determines the pairs. Every submitted edge has
// exactly one continuation, so tracing a cycle makes no branching choices.
// A simple closed orthogonal walk with four turns is a rectangle.
// A single loop may cross itself on ice. Rectangles may only cross each other.
pub(super) fn strands(g: &Grid, p: &Lines, shape: Shape<'_>) -> Violation {
    trace(g, p, shape, |_, _| {})
}

pub(super) fn trace(
    g: &Grid,
    p: &Lines,
    shape: Shape<'_>,
    mut visit: impl FnMut(usize, usize),
) -> Violation {
    if p.active.is_empty() {
        return Some(vec![]);
    }
    if let Some(bad) = p.first(|_, n| n % 2 != 0) {
        return Some(bad);
    }
    let mut seen = BTreeSet::new();
    let mut strand = vec![0; g.len()];
    for &start in &p.active {
        for &(next, _) in &p.links[start] {
            if seen.contains(&side(start, next)) {
                continue;
            }
            if matches!(shape, Shape::Single | Shape::Fire(_)) && !seen.is_empty() {
                return Some(vec![start, next]);
            }
            let id = seen.len() + 1;
            let (mut i, mut j) = (start, next);
            let mut turns = 0;
            loop {
                if (shape == Shape::Rectangles && strand[i] == id) || !seen.insert(side(i, j)) {
                    return Some(vec![i, j]);
                }
                strand[i] = id;
                visit(id, i);
                turns += usize::from(p.links[i].len() == 2 && !p.straight(g, i));
                let Some(&(k, _)) = p.links[j].iter().find(|&&(k, _)| {
                    if k == i || p.links[j].len() == 2 {
                        return k != i;
                    }
                    match shape {
                        Shape::Fire(bends) => bends[j].is_some_and(|b| b.joins(g, j, i, k)),
                        _ => g.pos[i].0 == g.pos[k].0 || g.pos[i].1 == g.pos[k].1,
                    }
                }) else {
                    return Some(vec![j]);
                };
                (i, j) = (j, k);
                if (i, j) == (start, next) {
                    break;
                }
            }
            if shape == Shape::Rectangles && turns != 4 {
                return Some(vec![start]);
            }
        }
    }
    None
}
