//! Evolmino checks only the squares submitted on the board. Directed
//! segments describe the problem and may arrive in any order.
use super::*;
use crate::regions::Pair;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Input {
    blocked: Cells,
    black: Cells,
    arrows: Vec<Pair>,
}

fn paths(g: &Grid, blocked: &[bool], arrows: &[Pair]) -> Option<Vec<Cells>> {
    if arrows.len() >= g.len() {
        return None;
    }
    let mut incoming = vec![false; g.len()];
    let mut next = vec![None; g.len()];
    for &[a, b] in arrows {
        if !g.adj.get(a)?.contains(&b)
            || blocked[a]
            || blocked[b]
            || next[a].replace(b).is_some()
            || std::mem::replace(&mut incoming[b], true)
        {
            return None;
        }
    }
    let mut paths = vec![];
    let mut used = 0;
    for start in g.all() {
        if incoming[start] || next[start].is_none() {
            continue;
        }
        let mut path = vec![start];
        let mut cell = start;
        while let Some(to) = next[cell] {
            used += 1;
            path.push(to);
            cell = to;
        }
        paths.push(path);
    }
    // A separate directed cycle would have no start.
    (used == arrows.len()).then_some(paths)
}

/// Translation preserves row-major order. The first square of the smaller
/// component must map to the first or second square of the larger one,
/// depending on whether the extra square precedes it. Check both offsets
/// in linear time, without rotating the shape or assuming ID order.
fn grows(g: &Grid, from: &[usize], to: &[usize], owners: &[usize]) -> bool {
    if from.is_empty() || to.len() != from.len() + 1 {
        return false;
    }
    let first = from.iter().map(|&i| g.pos[i]).min().unwrap();
    let origin = *to.iter().min_by_key(|&&i| g.pos[i]).unwrap();
    let second = *to
        .iter()
        .filter(|&&i| i != origin)
        .min_by_key(|&&i| g.pos[i])
        .unwrap();
    [origin, second].into_iter().any(|p| {
        let anchor = g.pos[p];
        let offset = (
            anchor.0 as isize - first.0 as isize,
            anchor.1 as isize - first.1 as isize,
        );
        from.iter()
            .all(|&i| g.step(i, offset).is_some_and(|j| owners[j] == owners[p]))
    })
}

pub(super) fn evaluate(g: &Grid, r: &mut Report, input: Input) -> Option<()> {
    let Input {
        blocked,
        black,
        arrows,
    } = input;
    if g.len() != g.h * g.w {
        return None;
    }
    let blocked = g.marked(&blocked)?;
    let dark = g.marked(&black)?;
    if black.iter().any(|&i| blocked[i]) {
        return None;
    }
    let paths = paths(g, &blocked, &arrows)?;
    let parts = g.components(black);
    let mut owners = vec![usize::MAX; g.len()];
    for (n, group) in parts.iter().enumerate() {
        for &i in group {
            owners[i] = n;
        }
    }
    let mut touches = vec![0; parts.len()];
    for &cell in paths.iter().flatten() {
        if dark[cell] {
            touches[owners[cell]] += 1;
        }
    }
    let mut short = None;
    let mut bad = None;
    for path in paths {
        let mut prev: Option<usize> = None;
        let mut count = 0;
        for &cell in &path {
            if !dark[cell] {
                continue;
            }
            let current = owners[cell];

            if let Some(p) = prev
                && bad.is_none()
                && touches[current] == 1
                && touches[p] == 1
                && !grows(g, &parts[p], &parts[current], &owners)
            {
                bad = Some(parts[current].clone());
            }
            prev = Some(current);
            count += 1;
        }
        if count < 2 && short.is_none() {
            short = Some(path);
        }
    }
    r.add(
        "growthTouch",
        touches
            .iter()
            .position(|&n| n != 1)
            .map(|n| parts[n].clone()),
    );
    r.add("growthCount", short);
    r.add("growthStep", bad);
    Some(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn check(g: &Grid, blocked: &[usize], black: &[usize], arrows: &[Pair]) -> Option<Report> {
        let mut r = Report::default();
        evaluate(
            g,
            &mut r,
            Input {
                blocked: blocked.to_vec(),
                black: black.to_vec(),
                arrows: arrows.to_vec(),
            },
        )?;
        Some(r)
    }

    #[test]
    fn arrow_order_is_directed_and_independent_of_record_order() {
        let g = grid(3, 5);
        let links = [[7, 8], [5, 6], [8, 9], [6, 7]];
        let squares = [2, 5, 7, 4, 9, 14];
        let r = check(&g, &[1], &squares, &links).unwrap();
        assert!(r.checks.values().all(|c| c.ok));
        let reversed = links.map(|[a, b]| [b, a]);
        let r = check(&g, &[1], &squares, &reversed).unwrap();
        assert!(!r.checks["growthStep"].ok);
        assert!(r.checks["growthCount"].ok && r.checks["growthTouch"].ok);
    }

    #[test]
    fn accepts_new_leading_square_but_no_rotations_or_extra_squares() {
        let g = grid(5, 5);
        let compare = |from: &[usize], to: &[usize]| {
            let mut owner = vec![usize::MAX; g.len()];
            for &i in to {
                owner[i] = 0;
            }
            grows(&g, from, to, &owner)
        };
        assert!(compare(&[0, 1, 6], &[19, 8, 14, 13]));
        assert!(compare(&[1, 6, 0], &[19, 14, 13, 18]));
        assert!(!compare(&[0, 1, 6], &[12, 13, 17, 22]));
        assert!(!compare(&[0, 1], &[12, 17, 22]));
        assert!(!compare(&[0], &[12, 17, 22]));
        assert!(!compare(&[0, 1, 6], &[12, 13, 18]));
    }

    #[test]
    fn checks_every_component_and_every_arrow() {
        let g = grid(3, 3);
        let arrows = [[0, 1], [1, 2], [8, 7], [7, 6]];
        let r = check(&g, &[], &[0, 2, 5], &arrows).unwrap();
        assert_eq!(r.checks["growthCount"].elements, Some(vec![8, 7, 6]));
        let r = check(&g, &[], &[0, 2, 5, 6], &arrows[..2]).unwrap();
        assert_eq!(r.checks["growthTouch"].elements, Some(vec![6]));
        let r = check(&g, &[], &[0, 1, 2], &arrows[..2]).unwrap();
        assert!(!r.checks["growthTouch"].ok);
        assert!(
            check(&g, &[], &[], &[])
                .unwrap()
                .checks
                .values()
                .all(|c| c.ok)
        );
    }

    #[test]
    fn rejects_invalid_arrows_and_sites() {
        let g = grid(2, 3);
        for edges in [
            &[[0, 1], [1, 0]][..],
            &[[0, 1], [2, 1]],
            &[[1, 0], [1, 2]],
            &[[1, 2], [1, 2]],
            &[[0, 1], [1, 4], [4, 3], [3, 0], [2, 5]],
            &[[0, 2]],
            &[[0, 4]],
            &[[0, 6]],
            &[[6, 0]],
            &[[0, 0]],
        ] {
            assert!(check(&g, &[], &[], edges).is_none());
        }
        for (wall, filled) in [
            (&[2][..], &[2][..]),
            (&[0], &[]),
            (&[1], &[]),
            (&[6], &[]),
            (&[], &[6]),
            (&[], &[1, 1]),
            (&[3, 3], &[]),
        ] {
            assert!(check(&g, wall, filled, &[[0, 1]]).is_none());
        }
    }

    #[test]
    fn all_small_translations_match_the_set_definition() {
        let g = grid(2, 3);
        for a in 1..64 {
            let from = g.all().filter(|i| a & (1 << i) != 0).collect::<Vec<_>>();
            for b in 1..64 {
                let to = g.all().filter(|i| b & (1 << i) != 0).collect::<Vec<_>>();
                let mut owner = vec![usize::MAX; g.len()];
                for &i in &to {
                    owner[i] = 0;
                }
                let expected = to.len() == from.len() + 1
                    && (-1..=1).any(|r| {
                        (-2..=2).any(|c| {
                            from.iter()
                                .all(|&p| g.step(p, (r, c)).is_some_and(|q| to.contains(&q)))
                        })
                    });
                assert_eq!(grows(&g, &from, &to, &owner), expected);
            }
        }
    }
}
