use super::*;
use crate::graph::tetromino;

pub(super) fn common(g: &Grid, r: &mut Report, black: Cells) -> Option<()> {
    let dark = g.marked(&black)?;
    r.add("checkShadeCellExist", black.is_empty().then(Vec::new));
    r.add("checkAdjacentShadeCell", g.adjacent(&black, &dark));
    r.add(
        "checkConnectUnshadeRB",
        g.components(g.all().filter(|&i| !dark[i])).get(1).cloned(),
    );
    Some(())
}

fn crossing(g: &Grid, owner: &[usize], dark: &[bool]) -> Violation {
    for line in g.lines() {
        let mut run = vec![];
        let mut count = 0;
        for &i in line {
            if dark[i] || run.last().is_some_and(|prev| !g.adj[i].contains(prev)) {
                run.clear();
                count = 0;
            }
            if dark[i] {
                continue;
            }
            if run.last().is_some_and(|&prev| owner[prev] != owner[i]) {
                count += 1;
            }
            run.push(i);
            if count > 1 {
                return Some(run);
            }
        }
    }
    None
}

pub(super) fn rooms(g: &Grid, r: &mut Report, black: Cells, rooms: Vec<Cells>) -> Option<()> {
    let dark = g.marked(&black)?;
    let owner = g.owners(&rooms)?;
    r.add("checkCountinuousUnshadeCell", crossing(g, &owner, &dark));
    for (name, shade) in [("checkRoomSymm", false), ("checkFractal", true)] {
        let bad = rooms.iter().find(|room| {
            let [top, left, bottom, right] = g.bounds(room);
            room.iter().any(|&i| {
                let (x, y) = g.pos[i];
                g.at(top + bottom - x, left + right - y)
                    .is_none_or(|j| owner[j] != owner[i] || shade && dark[i] != dark[j])
            })
        });
        r.add(name, bad.cloned());
    }
    let groups = g.components(black);
    r.add(
        "checkOverShadeCell",
        groups.iter().find(|a| a.len() > 2).cloned(),
    );
    r.add(
        "checkSingleShadeCell",
        groups.iter().find(|a| a.len() < 2).cloned(),
    );
    let mut over = None;
    let mut single = None;
    let mut empty = None;
    for room in rooms {
        let ids: Cells = room.iter().copied().filter(|&i| dark[i]).collect();
        match ids.len() {
            0 => {
                empty.get_or_insert(room);
            }
            1 => {
                single.get_or_insert(ids);
            }
            2 => r.highlights.extend(room),
            _ => {
                over.get_or_insert(ids);
            }
        }
    }
    r.add("checkOverShadeCellInArea", over);
    r.add("checkSingleShadeCellInArea", single);
    r.add("checkNoShadeCellInArea", empty);
    Some(())
}

pub(super) fn room_clues(
    g: &Grid,
    r: &mut Report,
    black: Cells,
    rooms: Vec<Cells>,
    labels: Labels,
) -> Option<()> {
    let dark = g.marked(&black)?;
    let owner = g.owners(&rooms)?;
    let mut given = vec![false; rooms.len()];
    let mut count = None;
    let mut short = None;
    let mut over = None;
    let mut sizes = vec![Vec::new(); rooms.len()];
    for group in groups(&g.adj, g.all().filter(|&i| !dark[i]), |i, j| {
        owner[i] == owner[j]
    }) {
        sizes[owner[group[0]]].push(group.len());
    }
    for (i, value) in labels {
        if value == UNKNOWN {
            continue;
        }
        let n = *owner.get(i)?;
        if value < 0 || std::mem::replace(&mut given[n], true) {
            return None;
        }
        if rooms[n].iter().filter(|&&j| dark[j]).count() as i64 != value {
            count.get_or_insert(vec![i]);
        }
        if value > 0 && sizes[n].iter().all(|&size| (size as i64) < value) {
            short.get_or_insert(vec![i]);
        }
        if over.is_none() && sizes[n].iter().any(|&size| size as i64 > value) {
            // Preserve this room's own traversal order for error highlighting.
            over = g
                .components(rooms[n].iter().copied().filter(|&j| !dark[j]))
                .into_iter()
                .find(|c| c.len() as i64 > value);
        }
    }
    r.add("checkShadeCellCount", count);
    r.add("checkAttainedSize", short);
    r.add("checkUnshadedSize", over);
    Some(())
}

pub(super) fn lits(g: &Grid, r: &mut Report, black: Cells, rooms: Vec<Cells>) -> Option<()> {
    let dark = g.marked(&black)?;
    let owner = g.owners(&rooms)?;
    r.add(
        "check2x2ShadeCell_lits",
        g.square(g.all(), &dark, true, true),
    );
    let groups = g.components(black.iter().copied());
    let missing = if groups.len() > 1 {
        let first = g.marked(&groups[0])?;
        Some(black.into_iter().filter(|&i| !first[i]).collect())
    } else {
        None
    };
    r.add("checkConnectShade_lits", missing);
    let mut invalid = vec![];
    let mut shapes = Vec::new();
    for room in &rooms {
        let points: Vec<_> = room
            .iter()
            .copied()
            .filter(|&i| dark[i])
            .map(|i| {
                let (x, y) = g.pos[i];
                [x as i32, y as i32]
            })
            .collect();
        let shape = tetromino(&points);
        shapes.push(shape);
        if shape.is_some() {
            r.highlights.extend(room);
        } else {
            invalid.extend_from_slice(room);
        }
    }
    r.add(
        "checkTetrominoInRoom_lits",
        (!invalid.is_empty()).then_some(invalid),
    );
    let same = rooms.iter().flatten().copied().find_map(|i| {
        let shape = shapes[owner[i]]?;
        if !dark[i] {
            return None;
        }
        g.adj[i]
            .iter()
            .copied()
            .find(|&j| dark[j] && owner[i] != owner[j] && shapes[owner[j]] == Some(shape))
            .map(|j| vec![i, j])
    });
    r.add("checkAdjacentSameTetromino_lits", same);
    Some(())
}

pub(super) fn cbanana(
    g: &Grid,
    r: &mut Report,
    black: Cells,
    labels: Option<Labels>,
) -> Option<()> {
    let dark = g.marked(&black)?;
    let blocks = groups(&g.adj, g.all(), |i, j| dark[i] == dark[j]);
    r.add(
        "checkShadeRect",
        blocks
            .iter()
            .find(|b| dark[b[0]] && !g.rectangular(b))
            .cloned(),
    );
    r.add(
        "checkUnshadeNotRect",
        blocks
            .iter()
            .find(|b| !dark[b[0]] && g.rectangular(b))
            .cloned(),
    );
    if let Some(labels) = labels {
        let owner = g.owners(&blocks)?;
        let mut bad = None;
        for (i, n) in labels {
            if n == UNKNOWN {
                continue;
            }
            if n <= 0 {
                return Some(());
            }
            let b = &blocks[*owner.get(i)?];
            if b.len() as i64 != n {
                bad = Some(b.clone());
                break;
            }
        }
        r.add("checkNumberSize", bad);
    }
    Some(())
}

pub(super) fn hitori(g: &Grid, r: &mut Report, black: Cells, labels: Labels) -> Option<()> {
    let dark = g.marked(&black)?;
    let values = g.lookup(&labels)?;
    let white: Cells = g.all().filter(|&i| !dark[i]).collect();
    r.add("checkAdjacentShadeCell_hitori", g.adjacent(&black, &dark));
    r.add(
        "checkConnectUnshadeRB_hitori",
        (g.components(white.iter().copied()).len() != 1).then_some(white),
    );
    let lines = g
        .lines()
        .map(|line| line.iter().copied().filter(|&i| !dark[i]).collect());
    r.add(
        "checkRowsColsSameQuesNumber_hitori",
        duplicates(lines, &values),
    );
    Some(())
}

pub(super) fn nurikabe(g: &Grid, r: &mut Report, black: Cells, labels: Labels) -> Option<()> {
    let dark = g.marked(&black)?;
    let values = g.lookup(&labels)?;
    let mut missing = labels.iter().find(|(i, _)| dark[*i]).map(|&(i, _)| vec![i]);
    let mut multiple = None;
    let mut size = None;
    for island in g.components(g.all().filter(|&i| !dark[i])) {
        let clues: Cells = island
            .iter()
            .copied()
            .filter(|&i| values[i].is_some())
            .collect();
        match clues.as_slice() {
            [] => {
                missing.get_or_insert(island);
            }
            &[i] => {
                let n = values[i]?;
                if n != UNKNOWN && island.len() as i64 != n {
                    size.get_or_insert(island);
                }
            }
            _ => {
                multiple.get_or_insert(clues);
            }
        }
    }
    r.add(
        "check2x2ShadeCell",
        g.square(black.iter().copied(), &dark, true, false),
    );
    r.add(
        "checkConnectShade",
        (g.components(black.iter().copied()).len() > 1).then_some(black),
    );
    r.add("checkNoNumberInUnshade", missing);
    r.add("checkDoubleNumberInUnshade", multiple);
    r.add("checkNumberAndUnshadeSize", size);
    Some(())
}

pub(super) fn nurimisaki(g: &Grid, r: &mut Report, black: Cells, labels: Labels) -> Option<()> {
    let dark = g.marked(&black)?;
    // Several annotation records may refer to one unique cell. Each
    // number constrains the view independently. None replaces another.
    let mut numbered = vec![false; g.len()];
    for &(i, _) in &labels {
        *numbered.get_mut(i)? = true;
    }
    r.test("checkNurimisakiShadeCellExist", !black.is_empty());
    r.add(
        "checkNurimisaki2x2ShadeCell",
        g.square(g.all(), &dark, true, true),
    );
    r.add("check2x2UnshadeCell", g.square(g.all(), &dark, false, true));
    let groups = g.components(g.all().filter(|&i| !dark[i]));
    let missing = if groups.len() > 1 {
        let first = g.marked(&groups[0])?;
        Some(g.all().filter(|&i| !dark[i] && !first[i]).collect())
    } else {
        None
    };
    r.add("checkConnectUnshade", missing);
    let cape = |i: usize| !dark[i] && g.adj[i].iter().filter(|&&j| !dark[j]).count() == 1;
    r.add(
        "checkCirclePromontory",
        labels
            .iter()
            .find(|(i, _)| !cape(*i))
            .map(|&(i, _)| vec![i]),
    );
    r.add(
        "checkNonCircleNotPromontory",
        g.all().find(|&i| !numbered[i] && cape(i)).map(|i| vec![i]),
    );
    let wrong = labels.into_iter().find_map(|(i, n)| {
        if n <= 0 {
            return None;
        }
        let mut visible = vec![i];
        if dark[i] {
            return Some(visible);
        }
        for direction in DIRS {
            let mut next = g.step(i, direction);
            while let Some(j) = next {
                if dark[j] {
                    break;
                }
                visible.push(j);
                next = g.step(j, direction);
            }
        }
        (visible.len() as i64 != n).then_some(visible)
    });
    r.add("checkViewOfNumber", wrong);
    Some(())
}

pub(super) fn runs(bits: impl IntoIterator<Item = bool>) -> Vec<i64> {
    let mut found = vec![];
    let mut length = 0;
    for bit in bits {
        if bit {
            length += 1;
        } else if length != 0 {
            found.push(length);
            length = 0;
        }
    }
    if length != 0 {
        found.push(length);
    }
    found
}

pub(super) fn tapa(
    g: &Grid,
    r: &mut Report,
    black: Cells,
    clues: Vec<(usize, Vec<i64>)>,
) -> Option<()> {
    let dark = g.marked(&black)?;
    g.marked(&clues.iter().map(|&(i, _)| i).collect::<Cells>())?;
    r.add(
        "check2x2ShadeCell_tapa",
        g.square(black.iter().copied(), &dark, true, false),
    );
    r.add(
        "checkConnectShade_tapa",
        (g.components(black.iter().copied()).len() > 1).then_some(black),
    );
    let bad = clues.into_iter().find_map(|(i, clue)| {
        if dark[i] {
            return Some(vec![i]);
        }
        let mut ring = [
            (-1, -1),
            (-1, 0),
            (-1, 1),
            (0, 1),
            (1, 1),
            (1, 0),
            (1, -1),
            (0, -1),
        ]
        .map(|dir| g.step(i, dir).is_some_and(|j| dark[j]));
        let start = ring.iter().position(|&v| !v).unwrap_or(0);
        ring.rotate_left(start);
        let mut lengths = runs(ring);
        if lengths.is_empty() {
            lengths.push(0);
        }
        if lengths.len() != clue.len() {
            return Some(vec![i]);
        }
        for n in clue {
            if n == UNKNOWN {
                continue;
            }
            let Some(k) = lengths.iter().position(|&v| v == n) else {
                return Some(vec![i]);
            };
            lengths.swap_remove(k);
        }
        None
    });
    r.add("checkNumberAndShade_tapa", bad);
    Some(())
}

pub(super) fn nonogram(
    g: &Grid,
    r: &mut Report,
    black: Cells,
    rows: Vec<Vec<i64>>,
    cols: Vec<Vec<i64>>,
) -> Option<()> {
    if g.len() != g.h * g.w || rows.len() != g.h || cols.len() != g.w {
        return None;
    }
    let dark = g.marked(&black)?;
    for (name, lines, clues) in [
        ("checkRowClue_nonogram", &g.rows, rows),
        ("checkColClue_nonogram", &g.cols, cols),
    ] {
        let bad = lines.iter().zip(clues).find_map(|(line, expected)| {
            let found = runs(line.iter().map(|&i| dark[i]));
            if found.is_empty() && expected.first() == Some(&0) {
                return None;
            }
            (found.len() != expected.len()
                || expected
                    .iter()
                    .zip(&found)
                    .any(|(&n, &m)| n != UNKNOWN && n != m))
            .then(|| line.clone())
        });
        r.add(name, bad);
    }
    Some(())
}

pub(super) fn akari(
    g: &Grid,
    r: &mut Report,
    walls: Cells,
    lamps: Cells,
    labels: Labels,
) -> Option<()> {
    let mut wall = g.marked(&walls)?;
    let light = g.marked(&lamps)?;
    g.lookup(&labels)?;
    for &(i, _) in &labels {
        wall[i] = true;
    }
    let mut conflict = lamps.iter().find(|&&i| wall[i]).map(|&i| vec![i]);
    let mut lit = vec![false; g.len()];
    for line in g.lines() {
        let mut start = 0;
        while start < line.len() {
            if wall[line[start]] {
                start += 1;
                continue;
            }
            let mut end = start + 1;
            while end < line.len() && !wall[line[end]] && g.adj[line[end]].contains(&line[end - 1])
            {
                end += 1;
            }
            let segment = &line[start..end];
            let mut bulbs = segment.iter().copied().filter(|&i| light[i]);
            if let Some(first) = bulbs.next() {
                if let Some(second) = bulbs.next() {
                    conflict.get_or_insert(vec![first, second]);
                }
                for &i in segment {
                    if !std::mem::replace(&mut lit[i], true) {
                        r.highlights.push(i);
                    }
                }
            }
            start = end;
        }
    }
    let wrong = labels.iter().find(|&&(i, n)| {
        n != UNKNOWN && g.adj[i].iter().filter(|&&j| light[j]).count() as i64 != n
    });
    r.add("checkLightConflict", conflict);
    r.add(
        "checkUnlit",
        g.all().find(|&i| !wall[i] && !lit[i]).map(|i| vec![i]),
    );
    r.add("checkWallNumberNe", wrong.map(|&(i, _)| vec![i]));
    Some(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_inconsistent_cells_before_indexing() {
        let cell = |neighbors| Board {
            height: 1,
            width: 1,
            cells: vec![(0, 0, neighbors)],
        };
        assert!(Grid::new(cell(vec![1])).is_none());
        let mut board = cell(vec![]);
        board.width = 2;
        board.cells.push((0, 0, vec![]));
        assert!(Grid::new(board).is_none());
        let g = Grid::new(cell(vec![])).unwrap();
        assert!(g.marked(&[1]).is_none());
        assert!(g.owners(&[vec![0], vec![0]]).is_none());
        assert!(g.lookup(&[(0, 2), (0, 3)]).is_none());
    }
    #[test]
    fn akari_stops_at_a_gap_and_shares_its_highlights() {
        let g = Grid::new(Board {
            height: 1,
            width: 4,
            cells: vec![(0, 3, vec![]), (0, 0, vec![2]), (0, 1, vec![1])],
        })
        .unwrap();
        let mut r = Report::default();
        akari(&g, &mut r, vec![], vec![1], vec![]).unwrap();
        assert_eq!(r.highlights, vec![1, 2]);
        assert_eq!(r.checks["checkUnlit"].elements, Some(vec![0]));
        assert!(r.checks["checkLightConflict"].ok);
    }
}
