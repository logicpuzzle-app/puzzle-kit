use super::*;
use std::collections::BTreeSet;

fn merged(g: &Grid, given: &Labels, entries: &Labels) -> Option<Vec<Option<i64>>> {
    g.lookup(given)?;
    let mut result = g.lookup(entries)?;
    for &(i, n) in given {
        if n == UNKNOWN {
            continue;
        }
        if result[i].replace(n).is_some_and(|entered| entered != n) {
            return None;
        }
    }
    Some(result)
}

pub(super) fn sudoku(
    g: &Grid,
    r: &mut Report,
    unused: Cells,
    rooms: Vec<Cells>,
    given: Labels,
    entries: Labels,
) -> Option<()> {
    let mut assigned = g.marked(&unused)?;
    let values = merged(g, &given, &entries)?;
    if rooms.is_empty() || unused.iter().any(|&i| values[i].is_some()) {
        return None;
    }
    let mut empty = None;
    for room in &rooms {
        if room.is_empty() {
            return None;
        }
        for &i in room {
            if std::mem::replace(assigned.get_mut(i)?, true) {
                return None;
            }
            if values[i].is_none_or(|n| n < 1 || n > room.len() as i64) {
                empty.get_or_insert(vec![i]);
            }
        }
    }
    if assigned.contains(&false) {
        return None;
    }
    r.add(
        "checkRowNumber",
        duplicates(g.rows.iter().cloned(), &values),
    );
    r.add(
        "checkColNumber",
        duplicates(g.cols.iter().cloned(), &values),
    );
    r.add("checkBlockNumber", duplicates(rooms, &values));
    r.add("checkEmptyCell", empty);
    Some(())
}

pub(super) fn simplegako(g: &Grid, r: &mut Report, given: Labels, entries: Labels) -> Option<()> {
    let values = merged(g, &given, &entries)?;
    let mut counts = vec![-1i64; g.len()]; // the intersection occurs in both lines
    for line in g.lines() {
        let mut freq = BTreeMap::new();
        for &i in line {
            if let Some(n) = values[i] {
                *freq.entry(n).or_insert(0i64) += 1;
            }
        }
        for &i in line {
            if let Some(n) = values[i] {
                counts[i] += freq[&n];
            }
        }
    }
    for (name, over) in [
        ("checkRowsColsTooManyNumber", true),
        ("checkRowsColsNotEnoughNumber", false),
    ] {
        let bad = entries
            .iter()
            .chain(&given)
            .find(|&&(i, n)| if over { counts[i] > n } else { counts[i] < n });
        r.add(name, bad.map(|&(i, _)| vec![i]));
    }
    r.add(
        "checkNoNumCell",
        g.all().find(|&i| values[i].is_none()).map(|i| vec![i]),
    );
    Some(())
}

pub(super) fn nanro(
    g: &Grid,
    r: &mut Report,
    rooms: Vec<Cells>,
    given: Labels,
    entries: Labels,
    circles: Cells,
) -> Option<()> {
    let owner = g.owners(&rooms)?;
    let mut values = merged(g, &given, &entries)?;
    let mut used = vec![false; g.len()];
    let mut order = vec![];
    for i in given.iter().chain(&entries).map(|&(i, _)| i).chain(circles) {
        if !std::mem::replace(used.get_mut(i)?, true) {
            order.push(i);
        }
    }
    let (mut multiple, mut over, mut short, mut empty) = (None, None, None, None);
    for room in &rooms {
        let distinct: BTreeSet<_> = room.iter().filter_map(|&i| values[i]).collect();
        let count = room.iter().filter(|&&i| used[i]).count() as i64;
        if count == 0 {
            empty.get_or_insert_with(|| room.clone());
        }
        if distinct.len() > 1 {
            multiple.get_or_insert_with(|| room.clone());
            continue;
        }
        let n = distinct.first().copied().unwrap_or(count);
        if count > n {
            over.get_or_insert_with(|| room.clone());
        }
        if count < n {
            short.get_or_insert_with(|| room.clone());
        }
        for &i in room {
            if used[i] {
                values[i] = Some(n);
            }
        }
    }
    let side = order.iter().find_map(|&i| {
        let value = values[i]?;
        g.adj[i]
            .iter()
            .copied()
            .find(|&j| owner[i] != owner[j] && values[j] == Some(value))
            .map(|j| vec![i, j])
    });
    r.add(
        "check2x2NumberCell",
        g.square(order.iter().copied(), &used, true, false),
    );
    r.add("checkSideAreaNumber", side);
    r.add("checkConnectNumber", g.components(order).get(1).cloned());
    r.add("checkNotMultiNum", multiple);
    r.add("checkNumCountOver", over);
    r.add("checkNumCountLack", short);
    r.add("checkNoEmptyArea", empty);
    Some(())
}

pub(super) fn kakuro(
    g: &Grid,
    r: &mut Report,
    sums: Vec<(usize, [Option<i64>; 2])>,
    entries: Labels,
    rows: Vec<Option<i64>>,
    cols: Vec<Option<i64>>,
) -> Option<()> {
    let walls = g.lookup(&sums)?;
    let mut values = g.lookup(&entries)?;
    if rows.len() != g.h || cols.len() != g.w {
        return None;
    }
    for (i, n) in entries {
        if walls[i].is_some() {
            return None;
        }
        if !(1..=9).contains(&n) {
            values[i] = None;
        }
    }
    for (a, axis) in [&rows, &cols].into_iter().enumerate() {
        for (index, sum) in axis.iter().enumerate() {
            if sum.is_none() {
                continue;
            }
            let first = if a == 0 {
                g.at(index, 0)?
            } else {
                g.at(0, index)?
            };
            if walls[first].is_some() {
                return None;
            }
        }
    }
    let mut runs = vec![];
    let mut wrong = None;
    let mut missing = None;
    for i in g.all().filter(|&i| walls[i].is_none()) {
        if values[i].is_none() {
            missing.get_or_insert(vec![i]);
        }
        let (x, y) = g.pos[i];
        for (axis, (dr, dc)) in [(0, 1), (1, 0)].into_iter().enumerate() {
            let sum = if let Some(j) = g.step(i, (-dr, -dc)) {
                let Some(bounds) = walls[j] else {
                    continue;
                };
                bounds[axis]
            } else if axis == 0 && y == 0 {
                rows[x]
            } else if axis == 1 && x == 0 {
                cols[y]
            } else {
                None
            };
            let mut run = vec![i];
            let mut next = g.step(i, (dr, dc));
            while let Some(j) = next {
                if walls[j].is_some() {
                    break;
                }
                run.push(j);
                next = g.step(j, (dr, dc));
            }
            if let Some(n) = sum
                && n > 0
                && wrong.is_none()
                && run
                    .iter()
                    .map(|&j| values[j])
                    .sum::<Option<i64>>()
                    .is_some_and(|v| v != n)
            {
                wrong = Some(run.clone());
            }
            runs.push(run);
        }
    }
    r.add("checkSameNumberInLine_kakuro", duplicates(runs, &values));
    r.add("checkSumOfNumberInLine_kakuro", wrong);
    r.add("checkNoNumCell_kakuro", missing);
    Some(())
}

fn walls(g: &Grid, edges: impl IntoIterator<Item = [usize; 2]>) -> Option<Vec<Cells>> {
    let mut result = vec![vec![]; g.len()];
    for [i, j] in edges {
        if !g.adj.get(i)?.contains(&j) {
            return None;
        }
        if result[i].contains(&j) {
            continue;
        }
        result[i].push(j);
        result[j].push(i);
    }
    Some(result)
}

pub(super) fn shikaku(
    g: &Grid,
    r: &mut Report,
    labels: Labels,
    borders: Vec<[usize; 2]>,
) -> Option<()> {
    let values = g.lookup(&labels)?;
    let blocked = walls(g, borders.iter().copied())?;
    let rooms = groups(&g.adj, g.all(), |i, j| !blocked[i].contains(&j));
    let owner = g.owners(&rooms)?;
    let mut size = None;
    let mut count = None;
    for room in &rooms {
        let mut n = 0;
        for value in room.iter().filter_map(|&i| values[i]) {
            n += 1;
            if value != UNKNOWN && value != -2 && value != room.len() as i64 {
                size.get_or_insert_with(|| room.clone());
            }
        }
        if n != 1 {
            count.get_or_insert((room.clone(), if n == 0 { "1" } else { "0" }));
        }
    }
    let (elements, tag) = count.unzip();
    r.checks.insert(
        "checkRoomOneNumber",
        Check {
            ok: elements.is_none(),
            elements,
            tag,
        },
    );
    r.add(
        "checkRoomRect",
        rooms.iter().find(|room| !g.rectangular(room)).cloned(),
    );
    r.add("checkRoomSize", size);
    r.add(
        "checkDividedRoom",
        borders
            .iter()
            .find(|&&[i, j]| owner[i] == owner[j])
            .map(|p| p.to_vec()),
    );
    Some(())
}

pub(super) fn fillomino(
    g: &Grid,
    r: &mut Report,
    unused: Cells,
    given: Labels,
    entries: Labels,
    problem: Vec<[usize; 2]>,
    borders: Vec<[usize; 2]>,
) -> Option<()> {
    let excluded = g.marked(&unused)?;
    let values = merged(g, &given, &entries)?;
    let clues = g.lookup(&given)?;
    if unused
        .iter()
        .any(|&i| values[i].is_some() || clues[i].is_some())
    {
        return None;
    }
    let active: Cells = g.all().filter(|&i| !excluded[i]).collect();
    let drawn = !borders.is_empty();
    let blocked = walls(g, problem.into_iter().chain(borders))?;
    let numeric = active.iter().all(|&i| values[i].is_some());
    let rooms = groups(&g.adj, active.iter().copied(), |i, j| {
        !blocked[i].contains(&j) && (!numeric || values[i] == values[j])
    });
    let mut owner = vec![None; g.len()];
    let mut exempt = vec![];
    for (n, room) in rooms.iter().enumerate() {
        for &i in room {
            owner[i] = Some(n);
        }
        let mut marked = room.iter().filter_map(|&i| clues[i]).peekable();
        exempt.push(marked.peek().is_some() && marked.all(|v| v == UNKNOWN));
    }
    let size = rooms.iter().find(|room| {
        room.iter()
            .any(|&i| values[i].is_some_and(|n| n != room.len() as i64))
    });
    r.add("checkRegionSize", size.cloned());
    let bad = active.iter().find_map(|&i| {
        let a = owner[i]?;
        g.adj[i].iter().find_map(|&j| {
            let b = owner[j]?;
            let invalid = if a == b {
                blocked[i].contains(&j)
            } else {
                rooms[a].len() == rooms[b].len() && !exempt[a] && !exempt[b]
            };
            invalid.then_some(vec![i, j])
        })
    });
    r.add("checkAdjacentSameNumber", bad);
    r.add(
        "checkEmptyCell_fillomino",
        (active.is_empty() || (!numeric && !drawn)).then(|| {
            active
                .into_iter()
                .filter(|&i| values[i].is_none())
                .collect()
        }),
    );
    Some(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn row() -> Grid {
        Grid::new(Board {
            height: 1,
            width: 3,
            cells: vec![(0, 2, vec![2]), (0, 0, vec![2]), (0, 1, vec![0, 1])],
        })
        .unwrap()
    }

    #[test]
    fn kakuro_reports_in_logical_order_not_slot_order() {
        let mut r = Report::default();
        kakuro(
            &row(),
            &mut r,
            vec![(1, [Some(7), None])],
            vec![(0, 2), (2, 2)],
            vec![None],
            vec![None; 3],
        )
        .unwrap();
        assert_eq!(
            r.checks["checkSameNumberInLine_kakuro"].elements,
            Some(vec![2, 0])
        );
        assert_eq!(
            r.checks["checkSumOfNumberInLine_kakuro"].elements,
            Some(vec![2, 0])
        );
        assert!(r.checks["checkNoNumCell_kakuro"].ok);
    }

    #[test]
    fn partial_numbers_and_borders_are_independent_inputs() {
        let mut r = Report::default();
        fillomino(
            &row(),
            &mut r,
            vec![],
            vec![(1, 2)],
            vec![],
            vec![],
            vec![[0, 2]],
        )
        .unwrap();
        assert!(r.checks.values().all(|c| c.ok));
        assert!(
            fillomino(
                &row(),
                &mut r,
                vec![],
                vec![(1, 2)],
                vec![(1, 1)],
                vec![],
                vec![]
            )
            .is_none()
        );
        assert!(shikaku(&row(), &mut r, vec![], vec![[0, 1]]).is_none());
    }
}
