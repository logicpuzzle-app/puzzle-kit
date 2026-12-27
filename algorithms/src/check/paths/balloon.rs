//! Check the given strings and balloon outlines. On a tie to a balloon,
//! a center line and a perpendicular outline occupy the same side.
use super::loops::side;
use super::*;
use crate::regions::Pair;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub(in crate::check) struct Input {
    gray: Cells,
    labels: Labels,
    paths: Links,
    borders: Vec<Pair>,
    separate: bool,
}

pub(in crate::check) fn evaluate(g: &Grid, report: &mut Report, input: Input) -> Option<()> {
    let Input {
        gray,
        labels,
        paths,
        borders,
        separate,
    } = input;
    if g.len() != g.h * g.w {
        return None;
    }
    let printed = g.lookup(&labels)?;
    let colored = g.marked(&gray)?;
    if labels
        .iter()
        .any(|&(i, n)| colored[i] || n != UNKNOWN && !(1..=4095).contains(&n))
    {
        return None;
    }
    let lines = Lines::new(g, paths, false)?;
    let mut walls = BTreeSet::new();
    for [i, j] in borders {
        if !g.adj.get(i)?.contains(&j) || !walls.insert(side(i, j)) {
            return None;
        }
    }
    let boxes = groups(&g.adj, gray, |i, j| !walls.contains(&side(i, j)));
    let mut balloon = vec![None; g.len()];
    for (k, cells) in boxes.iter().enumerate() {
        for &i in cells {
            balloon[i] = Some(k);
        }
    }
    report.add(
        "balloonRect",
        boxes.iter().find(|cells| !g.rectangular(cells)).cloned(),
    );
    // The frame supplies exterior sides. Reject both missing outlines
    // and stray interior dividers, including slits inside one rectangle.
    report.add(
        "balloonWalls",
        g.all().find_map(|i| {
            g.adj[i].iter().find_map(|&j| {
                (i < j && (balloon[i] != balloon[j]) != walls.contains(&side(i, j)))
                    .then(|| vec![i, j])
            })
        }),
    );

    let mut bad_path = lines.first(|i, degree| {
        if colored[i] {
            degree > 1
        } else if printed[i].is_some() {
            degree != 1
        } else {
            degree != 2
        }
    });
    let mut tied = vec![None; boxes.len()];
    let mut bad_tie = None;
    let mut bad_area = None;
    let mut string = vec![None; g.len()];
    for (k, path) in lines.groups.iter().enumerate() {
        let mut starts = path.iter().filter_map(|&i| printed[i].map(|n| (i, n)));
        let mut ends = path.iter().filter_map(|&i| balloon[i].map(|b| (i, b)));
        for &i in path {
            if !colored[i] {
                string[i] = Some(k);
            }
        }
        let (Some((i, n)), None, Some((j, b)), None) =
            (starts.next(), starts.next(), ends.next(), ends.next())
        else {
            bad_path.get_or_insert_with(|| path.clone());
            continue;
        };
        if let Some(other) = tied[b].replace(j) {
            bad_tie.get_or_insert_with(|| vec![other, j]);
        }
        if n != UNKNOWN && n as usize != boxes[b].len() {
            bad_area.get_or_insert_with(|| vec![i, j]);
        }
    }
    if labels.is_empty() {
        bad_path.get_or_insert_with(Vec::new);
    }
    report.add("balloonStrings", bad_path);
    report.add(
        "balloonTies",
        bad_tie.or_else(|| {
            tied.iter()
                .position(Option::is_none)
                .map(|b| boxes[b].clone())
        }),
    );
    report.add("balloonArea", bad_area);
    // Only two non-gray squares of the same string are subject to
    // the optional rule. Neighboring strings may touch normally.
    report.add(
        "balloonTouch",
        if separate {
            g.all().filter(|&i| string[i].is_some()).find_map(|i| {
                g.adj[i].iter().find_map(|&j| {
                    (i < j
                        && string[i] == string[j]
                        && !lines.links[i].iter().any(|&(a, _)| a == j))
                    .then(|| vec![i, j])
                })
            })
        } else {
            None
        },
    );
    Some(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn answer(
        g: &Grid,
        gray: &[usize],
        labels: &[(usize, i64)],
        links: &[Pair],
        borders: &[Pair],
        separate: bool,
    ) -> Option<Report> {
        let mut paths = vec![vec![]; g.len()];
        for &[a, b] in links {
            paths[a].push((b, 1));
            paths[b].push((a, 1));
        }
        let mut r = Report::default();
        evaluate(
            g,
            &mut r,
            Input {
                gray: gray.to_vec(),
                labels: labels.to_vec(),
                paths,
                borders: borders.to_vec(),
                separate,
            },
        )?;
        Some(r)
    }

    #[test]
    fn folded_string_changes_only_the_contact_rule() {
        let g = grid(2, 3);
        let run = |separate, n| {
            answer(
                &g,
                &[2],
                &[(5, n)],
                &[[5, 4], [4, 3], [3, 0], [0, 1], [1, 2]],
                &[[1, 2], [2, 5]],
                separate,
            )
            .unwrap()
        };
        assert!(run(false, 1).checks.values().all(|v| v.ok));
        assert!(run(false, UNKNOWN).checks.values().all(|v| v.ok));
        assert!(!run(false, 2).checks["balloonArea"].ok);
        let separate = run(true, 1);
        assert!(!separate.checks["balloonTouch"].ok);
        assert_eq!(separate.checks.values().filter(|v| !v.ok).count(), 1);
    }

    #[test]
    fn two_strings_may_touch_but_must_end_in_different_rectangles() {
        let g = grid(2, 2);
        let run = |walls: &[Pair]| {
            answer(
                &g,
                &[2, 3],
                &[(0, 1), (1, UNKNOWN)],
                &[[0, 2], [1, 3]],
                walls,
                true,
            )
            .unwrap()
        };
        assert!(run(&[[0, 2], [1, 3], [2, 3]]).checks.values().all(|v| v.ok));
        assert!(!run(&[[0, 2], [1, 3]]).checks["balloonTies"].ok);
        assert!(!run(&[[0, 2], [2, 3]]).checks["balloonWalls"].ok);
        assert!(!run(&[[0, 2], [1, 3], [2, 3], [0, 1]]).checks["balloonWalls"].ok);
    }

    #[test]
    fn reject_l_shapes_interior_slits_and_unattached_pieces() {
        let g = grid(2, 3);
        let run = |gray: &[usize], walls: &[Pair]| {
            answer(&g, gray, &[(0, UNKNOWN)], &[[0, 1]], walls, false).unwrap()
        };
        assert!(!run(&[1, 2, 5], &[]).checks["balloonRect"].ok);
        assert!(!run(&[1, 2, 4, 5], &[[0, 1], [3, 4], [1, 2]]).checks["balloonWalls"].ok);
        assert!(!run(&[1, 2], &[[1, 2]]).checks["balloonTies"].ok);
    }

    #[test]
    fn uncovered_cells_branches_and_loops_are_not_strings() {
        let g = grid(2, 3);
        let run =
            |links: &[Pair]| answer(&g, &[2], &[(5, 1)], links, &[[1, 2], [2, 5]], false).unwrap();
        for links in [
            vec![[5, 2]],
            vec![[5, 4], [4, 1], [4, 3], [1, 2]],
            vec![[5, 2], [0, 1], [1, 4], [4, 3], [3, 0]],
        ] {
            assert!(!run(&links).checks["balloonStrings"].ok);
        }
        assert!(
            !answer(&grid(1, 1), &[0], &[], &[], &[], false)
                .unwrap()
                .checks["balloonStrings"]
                .ok
        );
    }

    #[test]
    fn invalid_slots_labels_and_duplicate_sides_are_not_submission_data() {
        let g = grid(1, 3);
        let run = |gray: &[usize], n, walls: &[Pair]| {
            answer(&g, gray, &[(0, n)], &[[0, 1]], walls, false)
        };
        assert!(
            run(&[1, 2], 2, &[[0, 1]])
                .unwrap()
                .checks
                .values()
                .all(|c| c.ok)
        );
        assert!(run(&[0], 1, &[]).is_none());
        assert!(run(&[1, 1], 1, &[]).is_none());
        assert!(run(&[4], 1, &[]).is_none());
        assert!(run(&[1], 0, &[]).is_none());
        assert!(run(&[1], 1, &[[0, 1], [1, 0]]).is_none());
        assert!(run(&[1], 1, &[[0, 2]]).is_none());
    }
}
