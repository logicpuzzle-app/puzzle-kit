//! Pencils. Check the body outlines, tips, and strokes already on the
//! board. A tip's base, printed or drawn, is itself a boundary.
use super::loops::side;
use super::*;
use crate::regions::Pair;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(in crate::check) struct Input {
    paths: Links,
    tips: Labels,
    labels: Labels,
    borders: Vec<Pair>,
}

fn behind(direction: i64) -> Option<(isize, isize)> {
    match direction {
        1 => Some((1, 0)), // tip points up
        2 => Some((-1, 0)),
        3 => Some((0, 1)),
        4 => Some((0, -1)),
        _ => None,
    }
}

pub(in crate::check) fn evaluate(g: &Grid, report: &mut Report, input: Input) -> Option<()> {
    let Input {
        paths,
        tips,
        labels,
        borders,
    } = input;
    if g.len() != g.h * g.w {
        return None;
    }
    let p = Lines::new(g, paths, false)?;
    let points = g.lookup(&tips)?;
    g.lookup(&labels)?;
    if labels
        .iter()
        .any(|&(i, n)| points[i].is_some() || !(UNKNOWN..=4095).contains(&n))
    {
        return None;
    }
    let mut walls = BTreeSet::new();
    for [i, j] in borders {
        if !g.adj.get(i)?.contains(&j) || !walls.insert(side(i, j)) {
            return None;
        }
    }
    // Active path cells and tips cannot belong to the wooden body.
    let wood: Vec<_> = g
        .all()
        .map(|i| points[i].is_none() && p.links[i].is_empty())
        .collect();
    let mut rear = vec![None; g.len()];
    let mut base = BTreeSet::new();
    for &(i, d) in &tips {
        if let Some(j) = g.step(i, behind(d)?) {
            if !g.adj[i].contains(&j) {
                return None;
            }
            rear[i] = Some(j);
            base.insert(side(i, j));
        }
    }
    let bodies = groups(&g.adj, g.all().filter(|&i| wood[i]), |a, b| {
        !walls.contains(&side(a, b))
    });
    let mut owner = vec![None; g.len()];
    for (k, body) in bodies.iter().enumerate() {
        for &i in body {
            owner[i] = Some(k);
        }
    }
    let mut trace = p.first(|i, n| n > 2 || points[i].is_some() && n != 1);
    let mut length = vec![0; g.len()];
    for group in &p.groups {
        let mut ends = group.iter().filter(|&&i| points[i].is_some());
        match (ends.next(), ends.next()) {
            (Some(&i), None) => length[i] = group.len() - 1,
            _ if trace.is_none() => trace = Some(group.clone()),
            _ => (),
        }
    }
    report.add("pencilTrace", trace);
    let mut joined = vec![None; bodies.len()];
    let mut misplaced = None;
    for &(i, d) in &tips {
        let Some(k) = rear[i].and_then(|j| owner[j]) else {
            misplaced.get_or_insert_with(|| vec![i]);
            continue;
        };
        if let Some(other) = joined[k] {
            misplaced.get_or_insert_with(|| vec![other, i]);
            continue;
        }
        joined[k] = Some(i);
        let (r, c) = g.pos[i];
        if bodies[k].iter().any(|&j| {
            let (y, x) = g.pos[j];
            if d <= 2 { c != x } else { r != y }
        }) {
            misplaced.get_or_insert_with(|| bodies[k].clone());
        }
    }
    let unpaired = || {
        joined
            .iter()
            .position(Option::is_none)
            .map(|k| bodies[k].clone())
    };
    report.add("pencilBody", misplaced.or_else(unpaired));
    // A shared border between touching shafts separates two bodies.
    // A stroke between two path cells can never double as a border.
    let outline = g.all().find_map(|i| {
        g.adj[i].iter().find_map(|&j| {
            let edge = side(i, j);
            let required = owner[i] != owner[j];
            let drawn = walls.contains(&edge) || base.contains(&edge);
            (drawn != required).then_some(vec![i, j])
        })
    });
    report.add("pencilOutline", outline);
    report.add(
        "pencilClue",
        labels.iter().find_map(|&(i, n)| {
            // Zero forbids a tip but permits either wood or a stroke.
            (n != 0 && !owner[i].is_some_and(|k| n == UNKNOWN || n == bodies[k].len() as i64))
                .then_some(vec![i])
        }),
    );
    report.add(
        "pencilLength",
        joined.iter().enumerate().find_map(|(k, &tip)| {
            let i = tip?;
            (bodies[k].len() != length[i]).then_some(vec![i])
        }),
    );
    Some(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn submit(
        g: &Grid,
        tips: &[(usize, i64)],
        labels: &[(usize, i64)],
        lines: &[Pair],
        borders: &[Pair],
    ) -> Option<Report> {
        let mut paths = vec![vec![]; g.len()];
        for &[a, b] in lines {
            paths[a].push((b, 1));
            paths[b].push((a, 1));
        }
        let mut r = Report::default();
        evaluate(
            g,
            &mut r,
            Input {
                paths,
                tips: tips.to_vec(),
                labels: labels.to_vec(),
                borders: borders.to_vec(),
            },
        )?;
        Some(r)
    }

    #[test]
    fn four_tip_directions_and_pencil_bases() {
        for (h, w, d, tip, stroke) in [
            (1, 3, 4, 1, 2),
            (1, 3, 3, 1, 0),
            (3, 1, 2, 1, 2),
            (3, 1, 1, 1, 0),
        ] {
            let g = grid(h, w);
            let r = submit(&g, &[(tip, d)], &[], &[[tip, stroke]], &[]).unwrap();
            assert!(r.checks.values().all(|c| c.ok));
            let wrong = if d == 1 { 2 } else { 1 };
            assert!(
                !submit(&g, &[(tip, wrong)], &[], &[[tip, stroke]], &[])
                    .unwrap()
                    .checks["pencilBody"]
                    .ok
            );
        }
    }

    #[test]
    fn length_counts_edges_and_zero_is_different_from_a_question() {
        let g = grid(1, 5);
        let test = |labels: &[(usize, i64)]| {
            submit(&g, &[(2, 4)], labels, &[[2, 3], [3, 4]], &[]).unwrap()
        };
        assert!(
            test(&[(0, UNKNOWN), (1, 2), (3, 0)])
                .checks
                .values()
                .all(|c| c.ok)
        );
        assert!(test(&[(0, 0)]).checks["pencilClue"].ok);
        for clue in [(1, 3), (4, UNKNOWN), (3, 1)] {
            assert!(!test(&[clue]).checks["pencilClue"].ok);
        }
        let short = submit(&grid(1, 4), &[(2, 4)], &[], &[[2, 3]], &[]).unwrap();
        assert!(!short.checks["pencilLength"].ok);
    }

    #[test]
    fn bodies_must_be_straight_and_have_exactly_one_tip() {
        let g = grid(2, 3);
        let lines = &[[1, 2], [4, 5]];
        let tips = &[(1, 4), (4, 4)];
        let walls = &[[0, 3]];
        let legal = submit(&g, tips, &[], lines, walls).unwrap();
        assert!(legal.checks.values().all(|c| c.ok));
        assert!(!submit(&g, tips, &[], lines, &[]).unwrap().checks["pencilBody"].ok);
        assert!(
            !submit(&g, tips, &[], lines, &[[0, 3], [2, 5]])
                .unwrap()
                .checks["pencilOutline"]
                .ok
        );
        assert!(!submit(&g, &[(1, 4)], &[], lines, walls).unwrap().checks["pencilTrace"].ok);
        assert!(!submit(&g, &[], &[], &[], &[]).unwrap().checks["pencilBody"].ok);
        let both = submit(&grid(1, 5), &[(1, 3), (3, 4)], &[], &[[0, 1], [3, 4]], &[]).unwrap();
        assert!(!both.checks["pencilBody"].ok);
        let edge = submit(&grid(1, 3), &[(0, 4)], &[], &[[0, 1]], &[]).unwrap();
        assert!(!edge.checks["pencilBody"].ok);
    }

    #[test]
    fn curved_paths_need_complete_body_outlines() {
        let g = grid(2, 4);
        let tips = &[(2, 4), (5, 4)];
        let lines = &[[2, 3], [3, 7], [5, 6]];
        let borders = &[[0, 4], [1, 5]];
        assert!(
            submit(&g, tips, &[], lines, borders)
                .unwrap()
                .checks
                .values()
                .all(|c| c.ok)
        );
        assert!(!submit(&g, tips, &[], lines, &[[0, 4]]).unwrap().checks["pencilOutline"].ok);
        let bent = submit(
            &grid(2, 3),
            &[(1, 4)],
            &[],
            &[[1, 2], [2, 5]],
            &[[1, 4], [4, 5]],
        )
        .unwrap();
        assert!(!bent.checks["pencilBody"].ok);
        let g = grid(2, 5);
        let ring = submit(&g, &[(2, 4)], &[], &[[1, 2], [2, 7], [7, 6], [6, 1]], &[]).unwrap();
        assert!(!ring.checks["pencilTrace"].ok);
        let branch = submit(&g, &[(1, 4)], &[], &[[1, 2], [2, 3], [2, 7]], &[]).unwrap();
        assert!(!branch.checks["pencilTrace"].ok);
    }

    #[test]
    fn malformed_tips_borders_and_slots_fail_closed() {
        let g = grid(1, 3);
        for tips in [&[(3, 1)][..], &[(1, 5)], &[(1, 4), (1, 4)]] {
            assert!(submit(&g, tips, &[], &[], &[]).is_none());
        }
        assert!(submit(&g, &[(1, 1)], &[(1, 0)], &[], &[]).is_none());
        for borders in [&[[0, 2]][..], &[[0, 1], [1, 0]], &[[2, 3]]] {
            assert!(submit(&g, &[], &[], &[], borders).is_none());
        }
        assert!(submit(&g, &[], &[], &[[0, 2]], &[]).is_none());
    }
}
