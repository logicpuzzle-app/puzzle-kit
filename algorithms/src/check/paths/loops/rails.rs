//! Measure complete straight sections before associating them with rooms.
//! Room borders do not cut a track and unused squares do not form borders.
use super::*;

#[derive(Default)]
struct Lengths {
    clues: Cells,
    printed: BTreeSet<usize>,
    unknown: usize,
    actual: BTreeSet<usize>,
}

pub(super) fn lengths(
    g: &Grid,
    p: &Lines,
    lists: &[(usize, Vec<i64>)],
    skip: &[bool],
    walls: &BTreeSet<Pair>,
) -> Option<Violation> {
    let rooms = groups(&g.adj, g.all(), |i, j| !walls.contains(&side(i, j)));
    let owner = g.owners(&rooms)?;
    let mut counts = BTreeMap::<usize, Lengths>::new();
    let mut seen = vec![false; g.len()];
    for (i, ns) in lists {
        if ns.is_empty() || ns.len() > 9 || std::mem::replace(seen.get_mut(*i)?, true) || skip[*i] {
            return None;
        }
        let room = counts.entry(owner[*i]).or_default();
        room.clues.push(*i);
        for &n in ns {
            match n {
                UNKNOWN => room.unknown += 1,
                1..=9 => {
                    room.printed.insert(n as usize);
                }
                _ => return None,
            }
        }
    }

    // Visit each slot once per axis. A turn belongs to both sections.
    for axis in g.rows.iter().chain(&g.cols) {
        let mut i = 0;
        while i < axis.len() {
            let first = i;
            while i + 1 < axis.len() && p.links[axis[i]].contains(&(axis[i + 1], 1)) {
                i += 1;
            }
            if i > first {
                for &slot in &axis[first..=i] {
                    if let Some(room) = counts.get_mut(&owner[slot]) {
                        room.actual.insert(i - first);
                    }
                }
            }
            i += 1;
        }
    }
    Some(
        counts
            .into_values()
            .find(|room| {
                room.printed.len() + room.unknown != room.actual.len()
                    || !room.printed.is_subset(&room.actual)
            })
            .map(|room| room.clues),
    )
}
