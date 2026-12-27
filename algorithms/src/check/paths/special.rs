//! Castle Wall and Loop Special. Inspect the user's edge set only.
use super::loops::{Shape, trace};
use super::*;

pub(in crate::check) type Walls = Vec<(usize, (u8, usize, i64))>;

/// Count directed unit segments on either side of each wall. A wall
/// does not stop the scan. For inside/outside, a horizontal ray just
/// above the row intersects only the steps going north from that row.
pub(in crate::check) fn castle(g: &Grid, r: &mut Report, paths: Links, walls: Walls) -> Option<()> {
    if g.len() != g.w * g.h
        || walls
            .iter()
            .any(|&(_, (color, dir, n))| color > 2 || dir > 4 || !(UNKNOWN..=255).contains(&n))
    {
        return None;
    }
    let at = g.lookup(&walls)?;
    let p = Lines::new(g, paths, false)?;
    let degree = p.first(|_, n| n != 0 && n != 2);
    let blocked = p.first(|i, n| n > 0 && at[i].is_some());
    let closed = degree.is_none() && blocked.is_none() && p.groups.len() == 1;
    r.add("castleDegree", degree);
    r.add("castleWall", blocked);
    r.add(
        "castleLoop",
        (p.groups.len() != 1).then(|| p.groups.get(1).cloned().unwrap_or_default()),
    );
    r.add(
        "castleArrow",
        walls
            .iter()
            .find(|&&(_, (_, d, n))| d == 0 && n != UNKNOWN)
            .map(|&(i, _)| vec![i]),
    );
    let mut side = None;
    let mut count = None;
    let step = |i: usize, d: usize| {
        g.step(i, DIRS[d])
            .is_some_and(|j| p.links[i].contains(&(j, 1)))
    };
    for (lines, dir) in [(&g.rows, 3), (&g.cols, 1)] {
        for line in lines {
            let total = line.iter().filter(|&&i| step(i, dir)).count() as i64;
            let mut before = 0;
            let mut inside = false;
            for &i in line {
                if let Some((color, d, n)) = at[i] {
                    if closed && dir == 3 && color != 0 && (color == 1) != inside {
                        side.get_or_insert(vec![i]);
                    }
                    // Directions start at one. Here dir is the zero-based
                    // step to the next cell (east or south).
                    if n != UNKNOWN
                        && ((d == dir && before != n) || (d == dir + 1 && total - before != n))
                    {
                        count.get_or_insert(vec![i]);
                    }
                }
                before += i64::from(step(i, dir));
                if dir == 3 && closed {
                    inside ^= step(i, 0);
                }
            }
        }
    }
    r.add("castleSide", side);
    r.add("castleCount", count);
    Some(())
}

/// Pipes are four bits in DIRS order. A circle may have a number,
/// including zero. An unnumbered circle only establishes presence.
pub(in crate::check) fn loopsp(
    g: &Grid,
    r: &mut Report,
    paths: Links,
    circles: Labels,
    pipes: Labels,
) -> Option<()> {
    if g.len() != g.h * g.w || circles.iter().any(|&(_, n)| !(UNKNOWN..=4095).contains(&n)) {
        return None;
    }
    let values = g.lookup(&circles)?;
    let fixed = g.lookup(&pipes)?;
    if pipes
        .iter()
        .any(|&(i, n)| values[i].is_some() || !matches!(n, 3 | 5 | 6 | 9 | 10 | 12 | 15))
    {
        return None;
    }
    let p = Lines::new(g, paths, false)?;
    let degree = p.first(|i, n| n != 2 && !(n == 4 && values[i].is_none()));
    let broken = degree.is_some();
    r.add("pipeDegree", degree);
    r.add(
        "pipeShape",
        p.first(|i, _| {
            fixed[i].is_some_and(|mask| {
                DIRS.iter().enumerate().any(|(d, &offset)| {
                    let drawn = g
                        .step(i, offset)
                        .is_some_and(|j| p.links[i].contains(&(j, 1)));
                    drawn != (mask & (1 << d) != 0)
                })
            })
        }),
    );

    let mut missing = None;
    let mut conflict = None;
    if !broken {
        let mut owner = BTreeMap::new();
        let mut current = None;
        let mut numbered = None;
        let mut empty = None;
        // The shared walker always visits an entire cycle before starting
        // another. A crossing can be visited twice but cannot hold a circle.
        let invalid = trace(g, &p, Shape::Multiple, |id, i| {
            if current != Some(id) {
                if let Some(start) = empty {
                    missing.get_or_insert(vec![start]);
                }
                current = Some(id);
                empty = Some(i);
                numbered = None;
            }
            let Some(n) = values[i] else {
                return;
            };
            empty = None;
            if n == UNKNOWN {
                return;
            }
            let (other, first) = *owner.entry(n).or_insert((id, i));
            if other != id {
                conflict.get_or_insert(vec![first, i]);
            }
            let (label, cell) = *numbered.get_or_insert((n, i));
            if label != n {
                conflict.get_or_insert(vec![cell, i]);
            }
        });
        if invalid.is_some() {
            return None;
        }
        if let Some(start) = empty {
            missing.get_or_insert(vec![start]);
        }
    }
    r.add("pipeCircle", missing);
    r.add("pipeNumber", conflict);
    Some(())
}

#[cfg(test)]
mod tests {
    use super::*;
    fn cycles(n: usize, rings: &[&[usize]]) -> Links {
        let mut p = vec![vec![]; n];
        for ring in rings {
            for (&a, &b) in ring.iter().zip(ring.iter().cycle().skip(1)) {
                p[a].push((b, 1));
                p[b].push((a, 1));
            }
        }
        p
    }
    fn wall(walls: Walls) -> Option<Report> {
        let g = grid(5, 5);
        let mut r = Report::default();
        castle(
            &g,
            &mut r,
            cycles(25, &[&[6, 7, 8, 13, 18, 17, 16, 11]]),
            walls,
        )?;
        Some(r)
    }
    #[test]
    fn count_parallel_steps_past_a_wall_in_all_directions() {
        let r = wall(vec![
            (5, (2, 4, 2)),
            (9, (0, 3, 2)),
            (1, (0, 2, 2)),
            (23, (2, 1, 2)),
            (12, (1, 0, UNKNOWN)),
            (4, (0, 1, 0)),
        ])
        .unwrap();
        assert!(r.checks.values().all(|c| c.ok));
        assert!(!wall(vec![(12, (2, 0, UNKNOWN))]).unwrap().checks["castleSide"].ok);
        assert!(!wall(vec![(5, (0, 0, 1))]).unwrap().checks["castleArrow"].ok);
        assert!(!wall(vec![(5, (2, 4, 3))]).unwrap().checks["castleCount"].ok);
        assert!(!wall(vec![(7, (0, 4, 1))]).unwrap().checks["castleWall"].ok);
        let mut r = Report::default();
        let p = cycles(15, &[&[2, 3, 4, 9, 14, 13, 12, 7]]);
        castle(
            &grid(3, 5),
            &mut r,
            p,
            vec![(0, (2, 4, 2)), (1, (0, 4, UNKNOWN))],
        )
        .unwrap();
        assert!(r.checks.values().all(|c| c.ok));
    }
    #[test]
    fn reject_invalid_or_duplicate_wall_references() {
        for entry in [
            (25, (2, 1, 0)),
            (0, (3, 1, 0)),
            (1, (1, 5, 1)),
            (2, (1, 1, -2)),
            (3, (0, 2, 256)),
        ] {
            assert!(wall(vec![entry]).is_none());
        }
        assert!(wall(vec![(0, (1, 1, 0)), (0, (0, 0, UNKNOWN))]).is_none());
    }
    fn two(circles: Labels, pipes: Labels) -> Option<Report> {
        let mut r = Report::default();
        let p = cycles(8, &[&[0, 1, 5, 4], &[2, 3, 7, 6]]);
        loopsp(&grid(2, 4), &mut r, p, circles, pipes)?;
        Some(r)
    }
    #[test]
    fn separate_rings_need_circles_and_cannot_share_numbers_including_zero() {
        let ticks = vec![(0, 0), (4, 0), (2, UNKNOWN), (3, 1)];
        assert!(
            two(ticks.clone(), vec![(1, 6), (5, 5), (6, 9)])
                .unwrap()
                .checks
                .values()
                .all(|c| c.ok)
        );
        assert!(!two(vec![(0, UNKNOWN)], vec![]).unwrap().checks["pipeCircle"].ok);
        assert!(!two(vec![(0, 0), (2, 0)], vec![]).unwrap().checks["pipeNumber"].ok);
        assert!(
            !two(vec![(0, 0), (1, 2), (3, UNKNOWN)], vec![])
                .unwrap()
                .checks["pipeNumber"]
                .ok
        );
        assert!(!two(ticks, vec![(6, 3)]).unwrap().checks["pipeShape"].ok);
    }
    #[test]
    fn fixed_crossing_is_straight_and_cannot_contain_a_circle() {
        let g = grid(5, 5);
        let p = cycles(
            25,
            &[&[
                0, 1, 6, 7, 8, 9, 4, 3, 2, 7, 12, 17, 18, 13, 14, 19, 24, 23, 22, 21, 20, 15, 16,
                11, 10, 5,
            ]],
        );
        let mut r = Report::default();
        loopsp(
            &g,
            &mut r,
            p.clone(),
            vec![(0, 0), (3, 0)],
            vec![(7, 15), (2, 10), (12, 3)],
        )
        .unwrap();
        assert!(r.checks.values().all(|c| c.ok));
        loopsp(&g, &mut r, p, vec![(7, UNKNOWN)], vec![]).unwrap();
        assert!(!r.checks["pipeDegree"].ok);
        assert!(two(vec![(0, 0)], vec![(0, 10)]).is_none());
        assert!(two(vec![], vec![(1, 8)]).is_none());
        assert!(two(vec![(8, 0)], vec![]).is_none());
    }
}
