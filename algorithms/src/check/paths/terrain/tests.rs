use super::*;
use Kind::*;

fn example(
    g: &Grid,
    kind: Kind,
    walks: &[&[usize]],
    marks: &[usize],
    labels: &[(usize, i64)],
) -> Input {
    let mut paths = vec![vec![]; g.len()];
    for walk in walks {
        for pair in walk.windows(2) {
            paths[pair[0]].push((pair[1], 1));
            paths[pair[1]].push((pair[0], 1));
        }
    }
    Input {
        kind,
        paths,
        marks: marks.to_vec(),
        labels: labels.to_vec(),
        mirrors: vec![],
        borders: vec![],
        black: vec![],
        checks: BTreeSet::new(),
    }
}

fn verify(g: &Grid, mut input: Input, checks: &[&str]) -> bool {
    input.checks = checks.iter().map(|s| s.to_string()).collect();
    let mut report = Report::default();
    evaluate(g, &mut report, input).unwrap();
    checks.iter().all(|name| report.checks[*name].ok)
}

#[test]
fn crossing_goes_straight_and_does_not_join_two_loops() {
    let g = grid(3, 3);
    let eight = &[4, 1, 0, 3, 4, 5, 8, 7, 4];
    let ice = |marks: &[usize]| example(&g, Icewalk, &[eight], marks, &[(1, 3), (7, 3), (4, -1)]);
    let rules = [
        "terrainCycle",
        "terrainIce",
        "terrainVisit",
        "terrainLength",
    ];
    assert!(verify(&g, ice(&[4]), &rules));
    assert!(!verify(&g, ice(&[]), &rules));
    assert!(!verify(&g, ice(&[0, 4]), &rules));
    assert!(!verify(
        &g,
        example(&g, Ringring, &[eight], &[2, 6], &[]),
        &["terrainBoxes"]
    ));
    let g = grid(5, 5);
    let h = &[5, 6, 7, 8, 9, 14, 19, 18, 17, 16, 15, 10, 5];
    let v = &[1, 2, 3, 8, 13, 18, 23, 22, 21, 16, 11, 6, 1];
    let loops = example(&g, Icewalk, &[h, v], &[6, 8, 16, 18], &[]);
    assert!(!verify(&g, loops, &rules));
    let boxes = |blocked: &[usize]| example(&g, Ringring, &[h, v], blocked, &[]);
    assert!(verify(
        &g,
        boxes(&[0, 4, 12, 20, 24]),
        &["terrainBoxes", "terrainCover"]
    ));
    assert!(!verify(&g, boxes(&[0, 4, 20, 24]), &["terrainCover"]));
    assert!(!verify(
        &g,
        boxes(&[0, 4, 6, 12, 20, 24]),
        &["terrainCover"]
    ));
}

#[test]
fn barns_can_touch_walls_without_crossing_them() {
    let g = grid(2, 3);
    let ring = &[0, 1, 2, 5, 4, 3, 0];
    let board = |wall| {
        let mut b = example(&g, Barns, &[ring], &[1, 4], &[]);
        b.borders = vec![wall];
        b
    };
    let checks = ["terrainCycle", "terrainCover", "terrainIce", "terrainWalls"];
    assert!(verify(&g, board([1, 4]), &checks));
    assert!(!verify(&g, board([2, 5]), &checks));
    assert!(!verify(&g, example(&g, Barns, &[], &[], &[]), &checks));
    assert!(!verify(
        &g,
        example(&g, Barns, &[&[0, 1, 4, 3, 0]], &[], &[]),
        &checks
    ));
}

#[test]
fn energy_junctions_require_every_available_side_and_must_not_return() {
    let g = grid(2, 3);
    let ring = &[0, 1, 2, 5, 4, 3, 0];
    let checks = [
        "terrainNetwork",
        "terrainReturn",
        "terrainVisit",
        "terrainLength",
    ];
    let b =
        |marks: &[usize], labels: &[(usize, i64)]| example(&g, Energywalk, &[ring], marks, labels);
    assert!(verify(&g, b(&[0, 2], &[(1, 1), (3, 3), (4, 3)]), &checks));
    assert!(!verify(&g, b(&[0, 2], &[(1, 2)]), &checks));
    assert!(!verify(&g, b(&[0], &[]), &["terrainReturn"]));
    assert!(!verify(&g, b(&[0, 1], &[]), &["terrainNetwork"]));
    let junction =
        |marks: &[usize]| example(&g, Energywalk, &[ring, &[1, 4]], marks, &[(0, 2), (2, 2)]);
    assert!(verify(&g, junction(&[1, 4]), &checks));
    assert!(!verify(&g, junction(&[1]), &checks));
    assert!(!verify(&g, example(&g, Energywalk, &[], &[], &[]), &checks));
}

#[test]
fn both_white_and_colored_numbers_require_visits() {
    let g = grid(3, 3);
    let ring = &[0, 1, 2, 5, 8, 7, 6, 3, 0];
    let b = |labels: &[(usize, i64)]| example(&g, Icewalk, &[ring], &[1, 4, 7], labels);
    let rules = [
        "terrainVisit",
        "terrainLength",
        "terrainCycle",
        "terrainIce",
    ];
    assert!(verify(&g, b(&[(1, 1), (3, 3), (7, -1)]), &rules));
    assert!(!verify(&g, b(&[(3, 2)]), &rules));
    assert!(!verify(&g, b(&[(7, 2)]), &rules));
    assert!(!verify(&g, b(&[(4, -1)]), &rules));
    assert!(!verify(&g, b(&[(4, 1)]), &rules));
}

#[test]
fn geradeweg_counts_edges_and_tests_both_arms_of_an_unknown_corner() {
    let g = grid(2, 3);
    let ring = &[0, 1, 2, 5, 4, 3, 0];
    let b = |labels: &[(usize, i64)]| example(&g, Geradeweg, &[ring], &[], labels);
    let rules = ["terrainVisit", "terrainCycle", "terrainMeasure"];
    assert!(verify(&g, b(&[(1, 2), (4, -1)]), &rules));
    assert!(!verify(&g, b(&[(1, 3)]), &rules));
    for n in [-1, 0, 1, 2] {
        assert!(!verify(&g, b(&[(0, n)]), &rules));
    }
    let square = |i| {
        example(
            &g,
            Geradeweg,
            &[&[0, 1, 4, 3, 0]],
            &[],
            &[(0, 1), (3, 0), (i, -1)],
        )
    };
    assert!(verify(&g, square(1), &rules));
    assert!(!verify(&g, square(5), &rules));
}

#[test]
fn koburin_checks_every_non_clue_and_exact_zero() {
    let g = grid(3, 4);
    let ring = &[0, 1, 2, 3, 7, 11, 10, 9, 8, 4, 0];
    let b = |n, black: &[usize]| {
        let mut q = example(&g, Koburin, &[ring], &[], &[(5, n)]);
        q.black = black.to_vec();
        q
    };
    let checks = [
        "terrainCycle",
        "terrainBlack",
        "terrainAdjacent",
        "terrainCover",
    ];
    assert!(verify(&g, b(1, &[6]), &checks));
    assert!(verify(&g, b(-1, &[6]), &checks));
    assert!(!verify(&g, b(0, &[6]), &checks));
    assert!(!verify(&g, b(0, &[]), &checks));
    assert!(!verify(&g, b(-1, &[5, 6]), &checks));
    assert!(!verify(&g, b(1, &[6, 7]), &checks));
    let mut zero = b(0, &[]);
    zero.labels.push((6, -1));
    assert!(verify(&g, zero, &checks));
}

#[test]
fn reject_duplicate_marks_absent_sides_and_unknown_capabilities() {
    let g = grid(2, 3);
    let b = || example(&g, Barns, &[&[0, 1]], &[0], &[]);
    let bad = |x| assert!(evaluate(&g, &mut Report::default(), x).is_none());
    bad(Input {
        marks: vec![3, 3],
        ..b()
    });
    bad(Input {
        marks: vec![9],
        ..b()
    });
    bad(Input {
        borders: vec![[1, 4], [4, 1]],
        ..b()
    });
    bad(Input {
        borders: vec![[0, 5]],
        ..b()
    });
    bad(Input {
        checks: ["terrainBoxes".to_owned()].into_iter().collect(),
        ..b()
    });
    bad(Input {
        labels: vec![(0, 1)],
        ..b()
    });
    bad(Input {
        kind: Icewalk,
        labels: vec![(0, 1), (0, 1)],
        ..b()
    });
    let mut half = b();
    half.paths[1].clear();
    bad(half);
}

#[test]
fn a_visited_forest_has_three_neighbors_even_at_an_interior_cell() {
    let g = grid(3, 3);
    let branches = &[&[1, 4, 7][..], &[1, 2, 5, 8, 7], &[1, 0, 3, 6, 7]];
    let board = |marks: &[usize]| example(&g, Forestwalk, branches, marks, &[(4, 1), (3, 3)]);
    let checks = ["terrainForest", "terrainLength", "terrainVisit"];
    assert!(verify(&g, board(&[1, 7]), &checks));
    assert!(!verify(&g, board(&[1, 4, 7]), &checks));
    assert!(!verify(&g, board(&[7]), &checks));
    assert!(!verify(
        &g,
        example(&g, Forestwalk, &[], &[4], &[]),
        &checks
    ));
    let g = grid(4, 4);
    let two = example(
        &g,
        Forestwalk,
        &[&[0, 1, 5, 4, 0], &[10, 11, 15, 14, 10]],
        &[],
        &[],
    );
    assert!(!verify(&g, two, &checks));
}

#[test]
fn morning_compares_lengths_at_each_traversed_change_only() {
    let g = grid(2, 4);
    let ring = &[0, 1, 2, 3, 7, 6, 5, 4, 0];
    let board = |marks: &[usize]| example(&g, Morningwalk, &[ring], marks, &[]);
    let checks = ["terrainCycle", "terrainChange", "terrainLength"];
    assert!(verify(&g, board(&[0, 3]), &checks));
    // Top and bottom sections of length four share two changes.
    assert!(!verify(&g, board(&[0, 1, 2, 3]), &checks));
    // Matching lengths on just one change are enough to fail.
    assert!(!verify(&g, board(&[0, 2, 3]), &checks));
    // Marked neighbours on opposite sides do not join without a line.
    assert!(verify(&g, board(&[1, 5]), &checks));
}

#[test]
fn water_sections_of_two_cells_can_touch_without_becoming_a_longer_section() {
    let g = grid(2, 4);
    let ring = &[0, 1, 2, 3, 7, 6, 5, 4, 0];
    let board = |marks: &[usize]| example(&g, Waterwalk, &[ring], marks, &[(0, 2), (2, -1)]);
    let checks = [
        "terrainCycle",
        "terrainWater",
        "terrainLength",
        "terrainVisit",
    ];
    assert!(verify(&g, board(&[1, 2, 5, 6]), &checks));
    assert!(!verify(&g, board(&[1, 2, 3, 5]), &["terrainWater"]));
    assert!(!verify(&g, board(&[1, 0, 4]), &["terrainWater"]));
    assert!(!verify(&g, board(&[1, 2]), &["terrainLength"]));
}

#[test]
fn inactive_color_groups_do_not_satisfy_question_marks() {
    let g = grid(2, 3);
    for kind in [Forestwalk, Morningwalk, Waterwalk] {
        let unused = example(&g, kind, &[&[0, 1, 4, 3, 0]], &[2], &[(2, -1)]);
        assert!(!verify(&g, unused, &["terrainVisit"]));
    }
}

const FIRE: [&str; 4] = [
    "terrainCycle",
    "terrainFire",
    "terrainLength",
    "terrainVisit",
];

fn fire_report(g: &Grid, mut input: Input) -> Report {
    input.checks = FIRE.map(String::from).into_iter().collect();
    let mut report = Report::default();
    evaluate(g, &mut report, input).unwrap();
    report
}

#[test]
fn fire_pairs_leave_the_center_inside_for_both_diagonals() {
    let g = grid(3, 3);
    for (path, bend) in [
        ([4, 1, 0, 3, 4, 5, 8, 7, 4], Bend::UrDl),
        ([4, 1, 2, 5, 4, 3, 6, 7, 4], Bend::UlDr),
    ] {
        let fire = |marks: &[usize]| example(&g, Firewalk, &[&path], marks, &[(1, 3), (7, 3)]);
        let report = fire_report(&g, fire(&[4]));
        assert!(report.checks.values().all(|check| check.ok));
        assert_eq!(report.bends, [(4, bend)]);
        assert!(!verify(&g, fire(&[]), &FIRE));
        let mut reversed = path;
        reversed.reverse();
        let back = example(&g, Firewalk, &[&reversed], &[4], &[]);
        assert_eq!(fire_report(&g, back).bends, [(4, bend)]);
    }
}

#[test]
fn fire_requires_turns_and_measures_the_white_sections_between_them() {
    let g = grid(3, 3);
    let edge = &[0, 1, 2, 5, 8, 7, 6, 3, 0];
    let path = |marks: &[usize]| example(&g, Firewalk, &[edge], marks, &[(1, 1), (2, 1), (5, 1)]);
    let report = fire_report(&g, path(&[0, 2, 6, 8]));
    assert!(report.checks.values().all(|check| check.ok));
    assert_eq!(
        report.bends,
        [(0, Bend::Dr), (2, Bend::Dl), (6, Bend::Ur), (8, Bend::Ul)]
    );
    let result = fire_report(&g, path(&[0, 2, 3, 6, 8]));
    assert_eq!(result.checks["terrainFire"].elements, Some(vec![3]));
    assert!(!verify(&g, path(&[0, 2, 6]), &FIRE));
    assert!(!verify(
        &g,
        example(&g, Firewalk, &[edge], &[4], &[(4, -1)]),
        &FIRE
    ));
}

#[test]
fn fire_never_pairs_an_open_path_or_accepts_separate_or_nested_loops() {
    let g = grid(5, 5);
    let open = &[7, 12, 11, 6];
    let bottom = &[12, 13, 18, 17, 12];
    let report = fire_report(&g, example(&g, Firewalk, &[open, bottom], &[12], &[]));
    assert!(report.bends.is_empty());
    assert!(!report.checks["terrainCycle"].ok);
    let outer = &[0, 1, 2, 3, 4, 9, 14, 19, 24, 23, 22, 21, 20, 15, 10, 5, 0];
    let top = &[12, 7, 6, 11, 12];
    let nested = example(&g, Firewalk, &[top, bottom, outer], &[12], &[]);
    let result = fire_report(&g, nested);
    assert_eq!(result.bends, [(12, Bend::UlDr)]);
    assert!(!result.checks["terrainCycle"].ok);
    assert!(!verify(
        &g,
        example(&g, Firewalk, &[outer, top], &[12], &[]),
        &FIRE
    ));
}

#[test]
fn fire_sweeps_the_board_independently_of_slot_order() {
    let original = grid(3, 3);
    let order = [4, 7, 8, 2, 6, 1, 0, 3, 5];
    let slot = |i: usize| order.iter().position(|&v| v == i).unwrap();
    let cells = order
        .iter()
        .map(|&i| {
            let (r, c) = original.pos[i];
            (r, c, original.adj[i].iter().copied().map(slot).collect())
        })
        .collect();
    let g = Grid::new(Board {
        height: 3,
        width: 3,
        cells,
    })
    .unwrap();
    let path = [4, 1, 0, 3, 4, 5, 8, 7, 4].map(slot);
    let report = fire_report(&g, example(&g, Firewalk, &[&path], &[slot(4)], &[]));
    assert!(report.checks.values().all(|check| check.ok));
    assert_eq!(report.bends, [(slot(4), Bend::UrDl)]);
}
#[test]
fn mirrors_follow_the_open_sides_and_count_across_a_junction() {
    use Mirror::*;
    let g = grid(3, 3);
    let eight = &[4, 1, 0, 3, 4, 5, 8, 7, 4];
    let puzzle = || {
        let mut input = example(&g, Reflect, &[eight], &[], &[(0, 3), (1, 4), (3, 4)]);
        input.mirrors = vec![
            (0, BendRd),
            (1, BendDl),
            (3, BendUr),
            (4, Junction),
            (8, BendLu),
        ];
        input
    };
    let rules = [
        "terrainCycle",
        "reflectTurn",
        "reflectCross",
        "reflectLength",
    ];
    assert!(verify(&g, puzzle(), &rules));
    let mut wrong = puzzle();
    wrong.labels[1].1 = 3;
    assert!(!verify(&g, wrong, &["reflectLength"]));
    let mut rotated = puzzle();
    rotated.mirrors[0].1 = BendDl;
    assert!(!verify(&g, rotated, &["reflectTurn"]));
    let mut missed = puzzle();
    missed.mirrors.push((2, BendLu));
    assert!(!verify(&g, missed, &["reflectTurn"]));
    let mut unmarked = puzzle();
    unmarked.mirrors.remove(3);
    assert!(!verify(&g, unmarked, &["reflectCross"]));
    let mut extra = puzzle();
    extra.mirrors.push((7, Junction));
    assert!(!verify(&g, extra, &["reflectCross"]));
}

#[test]
fn mirrors_reject_duplicate_and_dangling_numbers() {
    for (at, n) in [(0, 0), (0, -1), (0, 6), (1, 3), (2, 3), (9, 3)] {
        let g = grid(3, 3);
        let mut input = example(&g, Reflect, &[], &[], &[(at, n)]);
        input.mirrors = vec![(0, Mirror::BendRd), (1, Mirror::Junction)];
        assert!(evaluate(&g, &mut Report::default(), input).is_none());
    }
    let g = grid(3, 3);
    for kind in [Reflect, Barns] {
        let mut input = example(&g, kind, &[], &[], &[]);
        input.mirrors.push((0, Mirror::BendRd));
        if kind == Reflect {
            input.mirrors.push((0, Mirror::BendUr));
        }
        assert!(evaluate(&g, &mut Report::default(), input).is_none());
    }
}
