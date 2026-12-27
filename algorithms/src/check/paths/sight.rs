//! Direction and number are independent. A direction of zero has no
//! dot/arrow. A value of -1 is unnumbered.
use super::*;

pub(in crate::check) type Clues = Vec<(usize, (usize, i64))>;
type Mark = Option<(usize, i64)>;

fn marks(g: &Grid, clues: &Clues, max: i64) -> Option<Vec<Mark>> {
    if clues
        .iter()
        .any(|&(_, (d, n))| d > 4 || !(UNKNOWN..=max).contains(&n))
    {
        return None;
    }
    g.lookup(clues)
}

/// Trace the drawn light starting on each printed dot. An undotted
/// firefly can receive any number of rays, including none. Every drawn
/// link must be used once, including on a return to the same firefly.
pub(in crate::check) fn firefly(
    g: &Grid,
    r: &mut Report,
    paths: Links,
    clues: Clues,
) -> Option<()> {
    let p = Lines::new(g, paths, false)?;
    let lights = marks(g, &clues, 255)?;
    let invalid = p.first(|i, n| lights[i].is_none() && n != 0 && n != 2);
    r.add("beamDegree", invalid);
    r.add(
        "beamConnected",
        (p.groups.len() != 1).then(|| p.groups.get(1).cloned().unwrap_or_default()),
    );
    let mut used = BTreeSet::new();
    let (mut direction, mut turns) = (None, None);
    for (start, (d, n)) in clues {
        if d == 0 {
            continue;
        }
        let Some(mut at) = g.step(start, DIRS[d - 1]) else {
            direction.get_or_insert(vec![start]);
            continue;
        };
        if !p.links[start].contains(&(at, 1)) {
            direction.get_or_insert(vec![start]);
            continue;
        }
        let mut prev = start;
        let mut bends = 0;
        loop {
            if !used.insert((prev.min(at), prev.max(at))) {
                direction.get_or_insert(vec![start, at]);
                break;
            }
            if let Some((incoming, _)) = lights[at] {
                if incoming > 0 && g.step(at, DIRS[incoming - 1]) == Some(prev) {
                    direction.get_or_insert(vec![start, at]);
                }
                if n != UNKNOWN && n != bends {
                    turns.get_or_insert(vec![start, at]);
                }
                break;
            }
            let &[(a, _), (b, _)] = p.links[at].as_slice() else {
                break;
            };
            if !p.straight(g, at) {
                bends += 1;
            }
            (prev, at) = (at, if a == prev { b } else { a });
        }
    }
    r.add("beamDirection", direction);
    r.add("beamTurns", turns);
    let extra = p.first(|i, _| {
        p.links[i]
            .iter()
            .any(|&(j, _)| i < j && !used.contains(&(i, j)))
    });
    r.add("beamSource", extra);
    Some(())
}

fn first_digit(
    g: &Grid,
    walls: &[Mark],
    digits: &[Option<i64>],
    mut at: usize,
    dir: (isize, isize),
) -> Option<usize> {
    loop {
        at = g.step(at, dir)?;
        if walls[at].is_some() {
            return None;
        }
        if digits[at].is_some() {
            return Some(at);
        }
    }
}

/// A snake is an entire side-connected group of submitted digits.
/// Consecutive ranks touch. A snake may also touch itself.
pub(in crate::check) fn hebi(
    g: &Grid,
    r: &mut Report,
    clues: Clues,
    entries: Labels,
) -> Option<()> {
    let walls = marks(g, &clues, 5)?;
    let digits = g.lookup(&entries)?;
    if entries
        .iter()
        .any(|&(i, n)| walls[i].is_some() || !(1..=5).contains(&n))
    {
        return None;
    }
    r.test(
        "snakeNumber",
        !entries.is_empty() || clues.iter().any(|&(_, (_, n))| n != UNKNOWN),
    );
    let mut wrong = None;
    for (i, (d, n)) in clues {
        if d == 0 || n == UNKNOWN {
            continue;
        }
        let seen = first_digit(g, &walls, &digits, i, DIRS[d - 1]);
        if seen.and_then(|j| digits[j]).unwrap_or(0) != n {
            wrong = Some([i].into_iter().chain(seen).collect());
            break;
        }
    }
    r.add("snakeSight", wrong);
    let (mut size, mut order, mut heads) = (None, None, None);
    for group in g.components(entries.into_iter().map(|(i, _)| i)) {
        let mut body = [usize::MAX; 5];
        for &i in &group {
            body[digits[i]? as usize - 1] = i;
        }
        if group.len() != 5 || body.contains(&usize::MAX) {
            size.get_or_insert(group);
            continue;
        }
        if let Some(pair) = body.windows(2).find(|p| !g.adj[p[0]].contains(&p[1])) {
            order.get_or_insert_with(|| pair.to_vec());
            continue;
        }
        let dir = DIRS
            .into_iter()
            .find(|&d| g.step(body[1], d) == Some(body[0]))?;
        if let Some(j) = first_digit(g, &walls, &digits, body[0], dir)
            && !body.contains(&j)
        {
            heads.get_or_insert(vec![body[0], j]);
        }
    }
    r.add("snakeGroup", size);
    r.add("snakeOrder", order);
    r.add("snakeHead", heads);
    Some(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn check_beams(clues: Clues, edges: &[(usize, usize)]) -> Option<Report> {
        let mut r = Report::default();
        let mut paths = vec![vec![]; 6];
        for &(i, j) in edges {
            paths[i].push((j, 1));
            paths[j].push((i, 1));
        }
        firefly(&grid(2, 3), &mut r, paths, clues)?;
        Some(r)
    }

    #[test]
    fn returning_ray_counts_only_interior_turns() {
        let edges = [(0, 1), (1, 4), (4, 3), (3, 0)];
        let r = check_beams(vec![(0, (4, 3)), (2, (0, 20))], &edges).unwrap();
        assert!(r.checks.values().all(|c| c.ok));
        assert!(!check_beams(vec![(0, (4, 2))], &edges).unwrap().checks["beamTurns"].ok);
        assert!(!check_beams(vec![(0, (1, UNKNOWN))], &edges).unwrap().checks["beamDirection"].ok);
        assert!(!check_beams(vec![], &edges).unwrap().checks["beamSource"].ok);
    }

    #[test]
    fn shared_receivers_are_distinct_from_shared_beams() {
        let edges = [(0, 1), (1, 2), (1, 4)];
        let lights = vec![(0, (4, 0)), (2, (3, UNKNOWN)), (1, (0, 4)), (4, (1, 0))];
        assert!(
            check_beams(lights, &edges)
                .unwrap()
                .checks
                .values()
                .all(|c| c.ok)
        );
        let two = vec![(0, (4, 0)), (2, (3, 0))];
        assert!(!check_beams(two.clone(), &edges).unwrap().checks["beamDegree"].ok);
        assert!(!check_beams(two, &edges[..2]).unwrap().checks["beamDirection"].ok);
        let apart = vec![(0, (4, 0)), (1, (0, 0)), (3, (4, 0)), (4, (0, 0))];
        assert!(!check_beams(apart, &[(0, 1), (3, 4)]).unwrap().checks["beamConnected"].ok);
        for invalid in [
            vec![(0, (5, 0))],
            vec![(0, (3, 256))],
            vec![(1, (0, 0)), (1, (2, 1))],
            vec![(6, (0, 0))],
        ] {
            assert!(check_beams(invalid, &[]).is_none());
        }
    }

    fn snake(clues: Clues, entries: Labels) -> Option<Report> {
        let mut r = Report::default();
        hebi(&grid(1, 11), &mut r, clues, entries)?;
        Some(r)
    }

    #[test]
    fn wall_blocks_vision_even_without_a_number_or_direction() {
        let entries = vec![
            (0, 5),
            (1, 4),
            (2, 3),
            (3, 2),
            (4, 1),
            (6, 1),
            (7, 2),
            (8, 3),
            (9, 4),
            (10, 5),
        ];
        assert!(!snake(vec![], entries.clone()).unwrap().checks["snakeHead"].ok);
        for n in [(0, UNKNOWN), (0, 3), (3, UNKNOWN), (4, 1)] {
            assert!(
                snake(vec![(5, n)], entries.clone())
                    .unwrap()
                    .checks
                    .values()
                    .all(|c| c.ok)
            );
        }
        assert!(!snake(vec![(5, (4, 0))], entries).unwrap().checks["snakeSight"].ok);
        let clues = vec![(0, (4, 0)), (2, (0, UNKNOWN))];
        assert!(
            snake(clues, vec![(3, 1), (4, 2), (5, 3), (6, 4), (7, 5)])
                .unwrap()
                .checks
                .values()
                .all(|c| c.ok)
        );
        assert!(!snake(vec![(0, (4, UNKNOWN))], vec![]).unwrap().checks["snakeNumber"].ok);
    }

    #[test]
    fn bodies_require_five_adjacent_ranks_but_may_touch_themselves() {
        for invalid in [
            vec![(0, 1)],
            vec![(0, 1), (1, 2), (2, 3), (3, 4), (4, 4)],
            vec![(0, 1), (1, 2), (2, 3), (3, 4), (4, 5), (5, 1)],
        ] {
            assert!(!snake(vec![], invalid).unwrap().checks["snakeGroup"].ok);
        }
        let out_of_order = vec![(0, 1), (1, 3), (2, 2), (3, 4), (4, 5)];
        assert!(!snake(vec![], out_of_order).unwrap().checks["snakeOrder"].ok);
        let mut r = Report::default();
        // 2 1 .
        // 3 4 5
        hebi(
            &grid(2, 3),
            &mut r,
            vec![],
            vec![(1, 1), (0, 2), (3, 3), (4, 4), (5, 5)],
        )
        .unwrap();
        assert!(r.checks.values().all(|c| c.ok));
        for invalid in [
            vec![(0, 0)],
            vec![(0, 6)],
            vec![(11, 1)],
            vec![(0, 2), (0, 2)],
        ] {
            assert!(snake(vec![], invalid).is_none());
        }
        assert!(snake(vec![(0, (4, 1))], vec![(0, 1)]).is_none());
        assert!(snake(vec![(1, (4, 6))], vec![]).is_none());
    }
}
