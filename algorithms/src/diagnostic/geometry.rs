use super::*;

pub(super) fn triangles(d: &Input, pairs: &[Pair]) -> Proof {
    let mut adjacent = vec![vec![]; d.n()];
    for &[a, b] in pairs {
        if d.cells[b].is_null() {
            adjacent[a].push(b);
        }
        if d.cells[a].is_null() {
            adjacent[b].push(a);
        }
    }
    for (i, neighbors) in adjacent.iter().enumerate() {
        let Some(n) = d.cells[i].as_i64() else {
            continue;
        };
        let present = neighbors.iter().filter(|&&j| d.value(j) != 0).count();
        let possible = neighbors
            .iter()
            .filter(|&&j| d.values[j] != Some(0))
            .count();
        if present as i64 > n || (possible as i64) < n {
            let mut cells = vec![i];
            cells.extend(neighbors);
            return Some(issue("triangle-count", cells));
        }
    }
    if d.values.iter().all(|&v| v == Some(0)) {
        return Some(issue("missing-triangle", []));
    }
    white_corner(d)
}

// A white arc around a lattice vertex covers two or four 45° sectors.
// Diagonally touching regions yield separate arcs. A full turn is legal.
const fn allowed() -> [bool; 256] {
    let mut valid = [false; 256];
    let mut mask = 0;
    while mask < 255 {
        let mut bits = mask as u8;
        while bits & 1 != 0 {
            bits = bits.rotate_left(1);
        }
        let mut ok = true;
        while bits != 0 {
            bits >>= bits.trailing_zeros();
            let n = bits.trailing_ones();
            if n != 2 && n != 4 {
                ok = false;
                break;
            }
            bits >>= n;
        }
        valid[mask] = ok;
        mask += 1;
    }
    valid[255] = true;
    valid
}
const SHAPES: [bool; 256] = allowed();

fn white_corner(d: &Input) -> Proof {
    for r in 0..=d.h {
        for c in 0..=d.w {
            let mut known = 0;
            let mut white = 0;
            let mut cells = vec![];
            for (k, (dy, dx)) in [(0, 0), (0, 1), (1, 1), (1, 0)].into_iter().enumerate() {
                let index = r
                    .checked_sub(dy)
                    .zip(c.checked_sub(dx))
                    .filter(|&(y, x)| y < d.h && x < d.w)
                    .map(|(y, x)| y * d.w + x)
                    .filter(|&i| d.cells[i].is_null());
                if index.is_some_and(|i| d.values[i].is_none()) {
                    continue;
                }
                known |= 3 << (2 * k);
                let Some(i) = index else {
                    continue;
                };
                cells.push(i);
                let tile = d.value(i) as usize;
                if tile > 4 {
                    return None;
                }
                let sectors = if tile == 0 {
                    3
                } else {
                    [0, 2, 3, 1][(tile + 3 - k) % 4]
                };
                white |= sectors << (2 * k);
            }
            if white != 0
                && !SHAPES
                    .iter()
                    .enumerate()
                    .any(|(mask, &ok)| ok && mask & known == white)
            {
                return Some(issue("white-corner", cells).at(r * (d.w + 1) + c));
            }
        }
    }
    None
}

fn cycle(count: usize, lines: Vec<Pair>) -> Option<Vec<Pair>> {
    let mut parent: Cells = (0..count).collect();
    let mut adj = vec![vec![]; count];
    fn root(parent: &mut [usize], mut i: usize) -> usize {
        while i != parent[i] {
            parent[i] = parent[parent[i]];
            i = parent[i];
        }
        i
    }
    for [a, b] in lines {
        let x = root(&mut parent, a);
        let y = root(&mut parent, b);
        if x == y {
            let route = path(&adj, b, a)?;
            let mut segments = vec![[a, b]];
            segments.extend(route.windows(2).map(|p| [p[0], p[1]]));
            return Some(segments);
        }
        parent[x] = y;
        adj[a].push(b);
        adj[b].push(a);
    }
    None
}

pub(super) fn diagonals(d: &Input) -> Proof {
    let clues = d.vertex_clues.as_ref()?;
    let mut touching = vec![vec![]; clues.len()];
    let mut possible = vec![0; clues.len()];
    let mut placed = vec![];
    let mut empty = vec![];
    let corners = |i: usize| {
        let a = i + i / d.w;
        [a, a + 1, a + d.w + 1, a + d.w + 2]
    };
    for i in 0..d.n() {
        let [a, b, c, e] = corners(i);
        if d.value(i) == 0 {
            empty.push(i);
            for v in [a, b, c, e] {
                possible[v] += 1;
            }
        } else {
            let line = if d.value(i) == 1 { [a, e] } else { [b, c] };
            placed.push(line);
            for v in line {
                touching[v].push(i);
                possible[v] += 1;
            }
        }
    }
    for (v, clue) in clues.iter().enumerate() {
        let Some(n) = clue.as_i64() else {
            continue;
        };
        if touching[v].len() as i64 > n {
            return Some(issue("diagonal-count", touching[v].clone()).at(v));
        }
        if possible[v] < n {
            let cells: Cells = (0..d.n()).filter(|&i| corners(i).contains(&v)).collect();
            return Some(issue("diagonal-count", cells).at(v));
        }
    }
    if let Some(segments) = cycle(clues.len(), placed) {
        return Some(issue("diagonal-cycle", []).sides(segments));
    }
    (d.judge && !empty.is_empty()).then(|| issue("missing-diagonal", empty))
}

pub(super) fn angles(d: &Input) -> Proof {
    let clues = d.vertex_clues.as_ref()?;
    let marks: Cells = (0..clues.len()).filter(|&i| !clues[i].is_null()).collect();
    let x = |i: usize| (i % (d.w + 1)) as i64;
    let y = |i: usize| (i / (d.w + 1)) as i64;
    let side = |a, b, v| (x(b) - x(a)) * (y(v) - y(a)) - (y(b) - y(a)) * (x(v) - x(a));
    let dot = |a, b, v| (x(a) - x(v)) * (x(b) - x(v)) + (y(a) - y(v)) * (y(b) - y(v));
    let mut through = vec![vec![]; clues.len()];
    let mut possible = vec![0; clues.len()];
    let mut lines: Vec<Pair> = vec![];
    let mut values = d.values.iter();
    for (k, &a) in marks.iter().enumerate() {
        for &b in &marks[k + 1..] {
            let value = *values.next()?;
            if value != Some(0) {
                possible[a] += 1;
                possible[b] += 1;
            }
            if value != Some(1) {
                continue;
            }
            if let Some(&i) = marks
                .iter()
                .find(|&&i| side(a, b, i) == 0 && dot(a, b, i) < 0)
            {
                return Some(issue("skipped-mark", []).at(i).sides(vec![[a, b]]));
            }
            through[a].push(b);
            through[b].push(a);
            for i in [a, b] {
                if through[i].len() > 2 {
                    return Some(
                        issue("vertex-branch", [])
                            .at(i)
                            .sides(through[i].iter().map(|&j| [i, j]).collect()),
                    );
                }
            }
            for &[c, e] in &lines {
                if side(a, b, c) * side(a, b, e) < 0 && side(c, e, a) * side(c, e, b) < 0 {
                    return Some(issue("crossing-segments", []).sides(vec![[a, b], [c, e]]));
                }
            }
            lines.push([a, b]);
        }
    }
    for &i in &marks {
        let &[a, b] = through[i].as_slice() else {
            continue;
        };
        if clues[i] == "question" {
            continue;
        }
        let angle = match dot(a, b, i).cmp(&0) {
            std::cmp::Ordering::Equal => "right-angle",
            std::cmp::Ordering::Greater => "acute",
            std::cmp::Ordering::Less => "obtuse",
        };
        if clues[i] != angle || side(a, b, i) == 0 {
            return Some(issue("wrong-angle", []).at(i).sides(vec![[a, i], [i, b]]));
        }
    }
    for (members, segments) in circuits(&through) {
        let used: std::collections::BTreeSet<_> = members.into_iter().collect();
        if let Some(&i) = marks.iter().find(|i| !used.contains(i)) {
            return Some(issue("isolated-mark", []).at(i).sides(segments));
        }
    }
    marks
        .into_iter()
        .find(|&i| possible[i] < 2)
        .map(|i| issue("vertex-end", []).at(i))
}
