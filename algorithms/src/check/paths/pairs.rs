//! Inspect the strokes actually present on the board. No missing link is inferred.
use super::*;

const WHITE: i64 = 1;
const BLACK: i64 = 2;
const GRAY: i64 = 3;

// Traverse a drawn straight segment only until its next circle. Each
// intermediate cell belongs to one such segment, including long spans.
fn opposite(g: &Grid, p: &Lines, marks: &[Option<i64>], start: usize, mut at: usize) -> Violation {
    let mut from = start;
    while marks[at].is_none() && p.straight(g, at) {
        let next = p.links[at].iter().find(|&&(i, _)| i != from)?.0;
        from = at;
        at = next;
    }
    (marks[at] == Some(BLACK)).then(|| vec![start, at])
}

pub(in crate::check) fn coffee(
    g: &Grid,
    r: &mut Report,
    paths: Links,
    labels: Labels,
) -> Option<()> {
    let p = Lines::new(g, paths, false)?;
    let marks = g.lookup(&labels)?;
    if labels
        .iter()
        .any(|&(_, v)| !matches!(v, WHITE | BLACK | GRAY))
    {
        return None;
    }
    r.add(
        "coffeeStraight",
        p.first(|i, n| n > 0 && marks[i].is_none() && !p.straight(g, i)),
    );
    let conflict = labels
        .iter()
        .filter(|&&(_, v)| v == WHITE)
        .find_map(|&(i, _)| {
            p.links[i]
                .iter()
                .find_map(|&(j, _)| opposite(g, &p, &marks, i, j))
        });
    r.add("coffeeNeighbors", conflict);

    // Lines::groups contains only touched cells. An isolated gray circle
    // is a complete group, but either other color must be connected.
    let mut gray = p.first(|i, n| n == 0 && matches!(marks[i], Some(WHITE | BLACK)));
    let mut balance = gray.clone();
    for group in &p.groups {
        let mut count = [0usize; 4];
        for &i in group {
            if let Some(color) = marks[i] {
                count[color as usize] += 1;
            }
        }
        if count[GRAY as usize] != 1 && gray.is_none() {
            gray = Some(group.clone());
        }
        if count[WHITE as usize] != count[BLACK as usize] && balance.is_none() {
            balance = Some(group.clone());
        }
    }
    r.add("coffeeGray", gray);
    r.add("coffeeBalance", balance);
    Some(())
}

pub(in crate::check) fn mintonette(
    g: &Grid,
    r: &mut Report,
    paths: Links,
    labels: Labels,
) -> Option<()> {
    let p = Lines::new(g, paths, false)?;
    let marks = g.lookup(&labels)?;
    if labels.iter().any(|&(_, n)| !(UNKNOWN..=4095).contains(&n)) {
        return None;
    }
    r.add(
        "mintonCover",
        p.first(|i, n| n != if marks[i].is_some() { 1 } else { 2 }),
    );
    let mut ends = None;
    let mut turns = None;
    for group in &p.groups {
        let n = group
            .iter()
            .filter(|&&i| marks[i].is_none() && p.links[i].len() == 2 && !p.straight(g, i))
            .count() as i64;
        let mut clues = group.iter().filter_map(|&i| marks[i]);
        match (clues.next(), clues.next(), clues.next()) {
            (Some(a), Some(b), None) => {
                if turns.is_none() && [a, b].into_iter().any(|v| v != UNKNOWN && v != n) {
                    turns = Some(group.clone());
                }
            }
            _ if ends.is_none() => ends = Some(group.clone()),
            _ => {}
        }
    }
    r.add("mintonPair", ends);
    r.add("mintonTurns", turns);
    Some(())
}

#[cfg(test)]
mod tests {
    use super::*;
    fn strokes(n: usize, sides: &[(usize, usize)]) -> Links {
        let mut paths = vec![Vec::new(); n];
        for &(a, b) in sides {
            paths[a].push((b, 1));
            paths[b].push((a, 1));
        }
        paths
    }
    #[test]
    fn coffee_separates_colors_at_circles_only() {
        let g = grid(1, 5);
        let sides = strokes(5, &[(0, 1), (1, 2), (2, 3), (3, 4)]);
        let run = |labels| {
            let mut r = Report::default();
            coffee(&g, &mut r, sides.clone(), labels).unwrap();
            r
        };
        let good = run(vec![(0, WHITE), (2, GRAY), (4, BLACK)]);
        assert!(good.checks.values().all(|c| c.ok));
        let bad = run(vec![(0, WHITE), (3, BLACK), (4, GRAY)]);
        assert_eq!(bad.checks["coffeeNeighbors"].elements, Some(vec![0, 3]));
        assert!(bad.checks["coffeeBalance"].ok);
        assert!(!run(vec![(0, GRAY), (4, GRAY)]).checks["coffeeGray"].ok);
        assert!(!run(vec![(0, WHITE), (4, GRAY)]).checks["coffeeBalance"].ok);
        assert!(!run(vec![(0, GRAY)]).checks["coffeeStraight"].ok);
    }
    #[test]
    fn gray_can_stand_alone_and_turns_or_branches_need_a_circle() {
        let g = grid(2, 3);
        let paths = strokes(6, &[(0, 1), (1, 4)]);
        let mut r = Report::default();
        coffee(
            &g,
            &mut r,
            paths.clone(),
            vec![(0, BLACK), (1, GRAY), (4, WHITE), (5, GRAY)],
        )
        .unwrap();
        assert!(r.checks.values().all(|c| c.ok));
        coffee(
            &g,
            &mut r,
            paths.clone(),
            vec![(0, BLACK), (4, WHITE), (5, GRAY)],
        )
        .unwrap();
        assert!(!r.checks["coffeeStraight"].ok);
        assert!(!r.checks["coffeeGray"].ok);
        coffee(&g, &mut r, strokes(6, &[]), vec![(1, WHITE)]).unwrap();
        assert!(!r.checks["coffeeBalance"].ok);
        assert!(coffee(&g, &mut r, paths.clone(), vec![(4, 0)]).is_none());
        assert!(coffee(&g, &mut r, paths.clone(), vec![(1, BLACK), (1, GRAY)]).is_none());
        assert!(coffee(&g, &mut r, paths, vec![(6, GRAY)]).is_none());
    }
    #[test]
    fn mintonette_counts_turns_at_intermediate_cells_and_keeps_zero() {
        let g = grid(2, 3);
        let paths = strokes(6, &[(0, 1), (1, 4), (4, 3), (2, 5)]);
        let run = |labels| {
            let mut r = Report::default();
            mintonette(&g, &mut r, paths.clone(), labels).unwrap();
            r
        };
        for n in [2, UNKNOWN] {
            assert!(
                run(vec![(0, n), (3, 2), (2, 0), (5, UNKNOWN)])
                    .checks
                    .values()
                    .all(|c| c.ok)
            );
        }
        assert!(!run(vec![(0, 2), (3, 0), (2, 0), (5, UNKNOWN)]).checks["mintonTurns"].ok);
        assert!(
            !run(vec![(0, UNKNOWN), (3, UNKNOWN), (2, 1), (5, UNKNOWN)]).checks["mintonTurns"].ok
        );
        assert!(!run(vec![(0, 2), (3, 2), (1, 2)]).checks["mintonCover"].ok);
        let mut r = Report::default();
        assert!(mintonette(&g, &mut r, paths.clone(), vec![(1, -2)]).is_none());
        assert!(mintonette(&g, &mut r, paths, vec![(1, 4096)]).is_none());
    }
    #[test]
    fn unmarked_loops_cannot_complete_a_cover() {
        let g = grid(2, 3);
        let mut r = Report::default();
        let edges = strokes(6, &[(0, 1), (1, 4), (4, 3), (3, 0), (2, 5)]);
        mintonette(&g, &mut r, edges, vec![(2, 0), (5, 0)]).unwrap();
        assert!(r.checks["mintonCover"].ok);
        assert!(!r.checks["mintonPair"].ok);
        mintonette(&g, &mut r, strokes(6, &[(2, 5)]), vec![(2, 0), (5, 0)]).unwrap();
        assert!(!r.checks["mintonCover"].ok);
    }
}
