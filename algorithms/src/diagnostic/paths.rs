use super::*;
use std::collections::{BTreeMap, BTreeSet};

pub(super) fn path(d: &Input, pairs: &[Pair]) -> Proof {
    let mut through = vec![vec![]; d.n()];
    let mut possible = through.clone();
    for (k, &[a, b]) in pairs.iter().enumerate() {
        if d.values[k] != Some(0) {
            possible[a].push(b);
            possible[b].push(a);
        }
        if d.value(k) == 1 {
            through[a].push(b);
            through[b].push(a);
        }
    }
    let incident = |i: usize| through[i].iter().map(move |&j| [i, j]);
    for (i, ends) in through.iter().enumerate() {
        if d.kind != Lasso && ends.len() > 2 {
            return Some(issue("line-branch", [i]).lines(incident(i).collect()));
        }
        if d.kind == Lasso && ends.len() == 3 && possible[i].len() < 4 {
            return Some(issue("line-cross", [i]).lines(incident(i).collect()));
        }
    }
    if d.kind != Detour && d.values.iter().all(|&v| v == Some(0)) {
        return Some(issue("no-loop", []));
    }
    for (i, ends) in through.iter().enumerate() {
        if possible[i].len() < 2 && (ends.len() == 1 || d.kind == Detour) {
            let reason = if d.kind == Detour {
                "line-required"
            } else {
                "line-end"
            };
            return Some(issue(reason, [i]).lines(incident(i).collect()));
        }
    }
    let bend = |i: usize, adj: &Cells| {
        adj.iter().any(|&j| j % d.w == i % d.w) && adj.iter().any(|&j| j % d.w != i % d.w)
    };
    if d.kind != Lasso || !d.values.contains(&None) {
        for (members, lines) in circuits(&through) {
            if d.kind == Lasso {
                if members.iter().filter(|&&i| bend(i, &through[i])).count() != 4 {
                    return Some(issue("loop-shape", []).lines(lines));
                }
            } else if d.kind == Detour && members.len() < d.n() {
                return Some(issue("early-loop", []).lines(lines));
            } else if d.kind == Country {
                let members: BTreeSet<_> = members.into_iter().collect();
                if let Some(other) =
                    (0..d.n()).find(|i| !through[*i].is_empty() && !members.contains(i))
                {
                    return Some(issue("separate-lines", [other]).lines(lines));
                }
            }
        }
    }
    let borders = d.borders.as_ref()?;
    for room in split(d.n(), pairs, borders, &vec![false; d.n()])?.rooms {
        let mut clues = room.iter().filter(|&&i| !d.cells[i].is_null());
        let Some(&i) = clues.next() else {
            continue;
        };
        if clues.next().is_some() {
            continue;
        }
        let Some(n) = d.cells[i].as_u64() else {
            continue;
        };
        if d.kind == Country && n == 0 {
            continue;
        }
        let certain: Cells = room
            .iter()
            .copied()
            .filter(|&i| {
                if d.kind == Detour {
                    bend(i, &through[i])
                } else {
                    !through[i].is_empty()
                }
            })
            .collect();
        let available = room
            .iter()
            .filter(|&&i| {
                if d.kind == Detour {
                    bend(
                        i,
                        if through[i].len() == 2 {
                            &through[i]
                        } else {
                            &possible[i]
                        },
                    )
                } else {
                    possible[i].len() >= 2
                }
            })
            .count();
        if certain.len() as u64 > n || (available as u64) < n {
            let reason = if d.kind == Detour {
                "room-bends"
            } else {
                "room-visits"
            };
            return Some(
                issue(reason, room).lines(certain.into_iter().flat_map(incident).collect()),
            );
        }
    }
    if d.kind == Country {
        for (k, &[a, b]) in pairs.iter().enumerate() {
            if borders[k] != 0 && possible[a].len() < 2 && possible[b].len() < 2 {
                return Some(issue("border-unvisited", [a, b]));
            }
        }
    }
    None
}

pub(super) fn digits(d: &Input, pairs: &[Pair]) -> Proof {
    let excluded: Vec<_> = d.cells.iter().map(Value::is_string).collect();
    for room in split(d.n(), pairs, d.borders.as_ref()?, &excluded)?.rooms {
        let mut seen = BTreeMap::new();
        for i in room {
            let value = d.value(i);
            if value != 0
                && let Some(other) = seen.insert(value, i)
            {
                return Some(issue("room-repeat", [other, i]));
            }
        }
    }
    for &[a, b] in pairs {
        if d.value(a) > 0 && d.values[a] == d.values[b] {
            return Some(issue("adjacent-repeat", [a, b]));
        }
    }
    for i in 0..d.n() {
        if !excluded[i] || d.cells[i] == "wall" {
            continue;
        }
        let Some(target) = d.target(i) else {
            continue;
        };
        if excluded[target] || d.value(target) == 0 {
            continue;
        }
        for dir in 1..=4 {
            if let Some(j) = d.next(i, dir)
                && j != target
                && d.value(j) >= d.value(target)
            {
                return Some(issue("arrow-maximum", [i, target, j]));
            }
        }
    }
    let missing: Cells = (0..d.n())
        .filter(|&i| !excluded[i] && d.value(i) == 0)
        .collect();
    (d.judge && !missing.is_empty()).then(|| issue("missing-digit", missing))
}

pub(super) fn arrows(d: &Input, pairs: &[Pair]) -> Proof {
    if let Some(i) = d.cells.iter().position(|v| v == "question") {
        return Some(issue("undirected-arrow", [i]));
    }
    let layout = split(d.n(), pairs, d.borders.as_ref()?, &vec![false; d.n()])?;
    for room in &layout.rooms {
        let marked: Cells = room.iter().copied().filter(|&i| d.value(i) != 0).collect();
        if marked.len() > 1 {
            return Some(issue("multiple-arrows", marked));
        }
    }
    let owner = |i: usize| layout.labels[i] as usize;
    let mut neighbors = vec![BTreeSet::new(); layout.rooms.len()];
    for &[a, b] in pairs {
        neighbors[owner(a)].insert(owner(b));
        neighbors[owner(b)].insert(owner(a));
    }
    for i in 0..d.n() {
        let dir = d.value(i);
        if dir == 0 {
            continue;
        }
        let mut next = d.next(i, dir);
        while let Some(j) = next
            && d.values[j] == Some(0)
        {
            next = d.next(j, dir);
        }
        let Some(j) = next else {
            return Some(issue("arrow-pair", [i]));
        };
        let Some(other) = d.values[j] else {
            continue;
        };
        if dir.abs_diff(other) != 2 {
            return Some(issue("arrow-pair", [i, j]));
        }
        if neighbors[owner(i)].contains(&owner(j)) {
            return Some(issue("facing-rooms", [i, j]));
        }
    }
    layout
        .rooms
        .into_iter()
        .find(|room| room.iter().all(|&i| d.values[i] == Some(0)))
        .map(|room| issue("missing-arrow", room))
}
