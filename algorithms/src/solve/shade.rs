use super::*;
use crate::graph::groups;

pub(super) fn heyawake(
    b: &Rect,
    rooms: Vec<Cells>,
    labels: Labels,
    limit: usize,
) -> Option<ResultBoard> {
    let mut m = Model::new(vec![BOTH; b.n]);
    let mut owner = vec![None; b.n];
    let numbers = b.labels(labels)?;
    for (room, cells) in rooms.into_iter().enumerate() {
        if cells.is_empty() {
            return None;
        }
        let mut count = None;
        for &i in &cells {
            if owner.get_mut(i)?.replace(room).is_some() {
                return None;
            }
            if let Some(n) = numbers[i]
                && n != -1
                && (n < 0 || count.replace(n).is_some())
            {
                return None;
            }
        }
        if let Some(n) = count {
            if n > cells.len() as i64 {
                return Some(ResultBoard::empty(Status::Unsolvable));
            }
            m.count(cells, n as usize, n as usize);
        }
    }
    if owner.contains(&None) {
        return None;
    }
    b.separated(&mut m, 0);
    // The shortest interval containing two consecutive room transitions
    // must contain a shaded cell. Entering the original room counts again.
    for line in b.lines() {
        let mut last = None;
        for j in 1..line.len() {
            if owner[line[j - 1]] == owner[line[j]] {
                continue;
            }
            if let Some(start) = last {
                m.count(line[start..=j].to_vec(), 1, j - start + 1);
            }
            last = Some(j - 1);
        }
    }
    Some(ResultBoard::from_bits(
        m.search(limit, |s| search::connect(s, &b.adj, NO)),
        0,
    ))
}

pub(super) fn nurimisaki(b: &Rect, labels: Labels, limit: usize) -> Option<ResultBoard> {
    let mut m = Model::new(vec![BOTH; b.n]);
    m.count((0..b.n).collect(), 1, b.n);
    for square in b.squares() {
        m.count(square, 1, 3);
    }
    for (i, number) in b.labels(labels)?.into_iter().enumerate() {
        let neighbors = &b.adj[i];
        if let Some(n) = number {
            m.set(i, NO);
            // Exactly one white neighbor. It determines the entire view.
            if neighbors.is_empty() || n == 1 || n > b.w.max(b.h) as i64 {
                return Some(ResultBoard::empty(Status::Unsolvable));
            }
            m.count(neighbors.clone(), neighbors.len() - 1, neighbors.len() - 1);
            if n == -1 {
                continue;
            }
            if n < 2 {
                return None;
            }
            for d in DIRS {
                let Some(first) = b.step(i, d) else {
                    continue;
                };
                let mut ray = b.ray(i, d).take(n as usize);
                let mut valid = true;
                for _ in 1..n {
                    if let Some(j) = ray.next() {
                        if first != j {
                            m.either(vec![(first, YES), (j, NO)]);
                        }
                    } else {
                        m.set(first, YES);
                        valid = false;
                        break;
                    }
                }
                if valid && let Some(j) = ray.next() {
                    m.either(vec![(first, YES), (j, YES)]);
                }
            }
        } else {
            let mut vars = neighbors.clone();
            vars.push(i);
            let shade = 1u16 << neighbors.len();
            m.table(vars, |bits| {
                bits & shade != 0 || bits.count_ones() as usize + 1 != neighbors.len()
            });
        }
    }
    Some(ResultBoard::from_bits(
        m.search(limit, |s| search::connect(s, &b.adj, NO)),
        0,
    ))
}

pub(super) fn nurikabe(
    b: &Rect,
    labels: Labels,
    fixed: Cells,
    limit: usize,
) -> Option<ResultBoard> {
    let mut m = Model::new(vec![BOTH; b.n]);
    let numbers = b.labels(labels)?;
    let mut white = 0;
    for (i, &clue) in numbers.iter().enumerate() {
        if let Some(n) = clue {
            if n < 1 {
                return None;
            }
            if n > (b.n - white) as i64 {
                return Some(ResultBoard::empty(Status::Unsolvable));
            }
            white += n as usize;
            m.set(i, NO);
        }
    }
    for i in fixed {
        if i >= b.n {
            return None;
        }
        m.set(i, YES);
    }
    m.count((0..b.n).collect(), b.n - white, b.n - white);
    for square in b.squares() {
        m.count(square, 0, 3);
    }
    let result = m.search(limit, |s| {
        search::connect(s, &b.adj, YES)?;
        islands(b, s, &numbers)
    });
    Some(ResultBoard::from_bits(result, 0))
}

/// A confirmed white component cannot contain two clues. If it has not
/// reached its required size, a unique remaining exit must be white. Also
/// bound the possible extent of each island by distance through non-black
/// cells, respecting contact with other confirmed islands.
fn islands(b: &Rect, s: &mut State, numbers: &[Option<i64>]) -> Valid {
    let parts = groups(&b.adj, (0..b.n).filter(|&i| s.vars[i] == NO), |_, _| true);
    let mut owner = vec![None; b.n];
    let mut seeds = vec![];
    for group in &parts {
        let mut labels = group.iter().copied().filter(|&i| numbers[i].is_some());
        let seed = labels.next();
        if labels.next().is_some() {
            return Err(Conflict);
        }
        let target = seed.and_then(|i| numbers[i]).map(|n| n as usize);
        if target.is_some_and(|n| n < group.len()) {
            return Err(Conflict);
        }
        if let Some(i) = seed {
            seeds.push(i);
        }
        let mut exit = None;
        let mut several = false;
        let complete = target == Some(group.len());
        for &i in group {
            owner[i] = seed;
            for &j in &b.adj[i] {
                if s.vars[j] != BOTH {
                    continue;
                }
                if complete {
                    s.retain(j, YES)?;
                } else if let Some(prev) = exit {
                    several |= prev != j;
                } else {
                    exit = Some(j);
                }
            }
        }
        if !complete && !several {
            let j = exit.ok_or(Conflict)?;
            s.retain(j, NO)?;
            // Recompute components with this new white connection first.
            return Ok(());
        }
    }
    let mut contact = vec![None; b.n];
    for (i, label) in contact.iter_mut().enumerate() {
        if s.vars[i] != BOTH {
            continue;
        }
        for &j in &b.adj[i] {
            if let Some(seed) = owner[j]
                && label.replace(seed).is_some_and(|n| n != seed)
            {
                s.retain(i, YES)?;
                break;
            }
        }
    }
    let mut possible = vec![false; b.n];
    let mut visited = vec![usize::MAX; b.n];
    let mut queue = Vec::new();
    for seed in seeds {
        let size = numbers[seed].ok_or(Conflict)? as usize;
        queue.clear();
        queue.push((seed, 1));
        visited[seed] = seed;
        let mut head = 0;
        while head < queue.len() {
            let (i, d) = queue[head];
            head += 1;
            possible[i] = true;
            if d >= size {
                continue;
            }
            for &j in &b.adj[i] {
                if visited[j] == seed
                    || s.vars[j] == YES
                    || owner[j].is_some_and(|n| n != seed)
                    || contact[j].is_some_and(|n| n != seed)
                {
                    continue;
                }
                visited[j] = seed;
                queue.push((j, d + 1));
            }
        }
        if queue.len() < size {
            return Err(Conflict);
        }
        if queue.len() == size {
            for &(j, _) in &queue {
                s.retain(j, NO)?;
            }
        }
    }
    for (i, white) in possible.into_iter().enumerate() {
        if !white {
            s.retain(i, YES)?;
        }
    }
    Ok(())
}
