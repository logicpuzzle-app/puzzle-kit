use super::*;

fn board(g: &Grid, paths: &[&[usize]], borders: &[Pair]) -> Input {
    let mut input = Input {
        paths: vec![vec![]; g.len()],
        borders: borders.to_vec(),
        ..Default::default()
    };
    for path in paths {
        for w in path.windows(2) {
            input.paths[w[0]].push((w[1], 1));
            input.paths[w[1]].push((w[0], 1));
        }
    }
    input
}

fn check(g: &Grid, mut input: Input, keys: &[&str]) -> bool {
    input.checks = keys.iter().map(|k| k.to_string()).collect();
    let mut r = Report::default();
    evaluate(g, &mut r, input).unwrap();
    keys.iter().all(|key| r.checks[*key].ok)
}

#[test]
fn require_one_cycle_but_no_border_if_there_is_only_one_room() {
    let g = grid(2, 4);
    let keys = ["roomLoopDegree", "roomLoopSingle", "roomLoopOnce"];
    let ring = &[0, 1, 2, 3, 7, 6, 5, 4, 0];
    assert!(check(&g, board(&g, &[ring], &[]), &keys));
    assert!(!check(&g, board(&g, &[], &[]), &keys));
    assert!(!check(&g, board(&g, &[&[0, 1]], &[]), &keys));
    let left = &[0, 1, 5, 4, 0];
    assert!(!check(&g, board(&g, &[left], &[[1, 2], [5, 6]]), &keys));
    assert!(!check(&g, board(&g, &[left, &[2, 3, 7, 6, 2]], &[]), &keys));
}

#[test]
fn unfinished_borders_count_both_ends_and_each_room_turns_locally() {
    let g = grid(2, 3);
    let ring = &[0, 1, 2, 5, 4, 3, 0];
    let one = || board(&g, &[ring], &[[0, 1]]);
    let two = || board(&g, &[ring], &[[0, 1], [1, 2]]);
    assert!(check(&g, one(), &["roomLoopOnce"]));
    assert!(!check(&g, one(), &["roomLoopTwice"]));
    assert!(check(&g, two(), &["roomLoopTwice"]));
    assert!(!check(&g, two(), &["roomLoopOnce"]));
    let mut split = board(&g, &[ring], &[[0, 1], [3, 4], [1, 2], [4, 5]]);
    split.labels = vec![(0, 2), (1, 0), (5, -1)];
    assert!(check(&g, split, &["roomLoopTurns", "roomLoopCover"]));
    let mut bad = one();
    bad.labels = vec![(3, 0)];
    assert!(!check(&g, bad, &["roomLoopTurns"]));
}

#[test]
fn marks_select_one_whole_kind_and_alternate_only_across_distinct_rooms() {
    let g = grid(2, 3);
    let shape = |labels| Input {
        labels,
        ..board(&g, &[&[0, 1, 4, 3, 0]], &[[0, 3], [1, 4], [2, 5]])
    };
    let keys = ["roomLoopSymbols", "roomLoopAlternate", "roomLoopOnce"];
    assert!(check(
        &g,
        shape(vec![(0, 1), (1, 1), (2, 2), (3, 2)]),
        &keys
    ));
    assert!(!check(&g, shape(vec![(0, 1), (1, 2), (3, 2)]), &keys));
    assert!(!check(&g, shape(vec![(0, 1), (2, 1), (3, 2)]), &keys));
    assert!(!check(&g, shape(vec![(0, 1), (3, 1)]), &keys));
    assert!(!check(&g, shape(vec![(3, 1)]), &keys));
    assert!(check(
        &g,
        Input {
            labels: vec![(0, 2)],
            ..board(&g, &[&[0, 1, 4, 3, 0]], &[[1, 0]])
        },
        &keys
    ));
}

#[test]
fn room_sides_coverage_and_unused_rooms_are_separate() {
    let g = grid(2, 4);
    let path = &[0, 1, 5, 4, 0];
    let entire = || board(&g, &[path], &[[1, 2], [5, 6]]);
    assert!(check(
        &g,
        entire(),
        &["roomLoopAll", "roomLoopApart", "roomLoopSide"]
    ));
    assert!(!check(&g, board(&g, &[path], &[]), &["roomLoopAll"]));
    let adjacent = || board(&g, &[path], &[[1, 2], [5, 6], [2, 3], [6, 7]]);
    assert!(!check(&g, adjacent(), &["roomLoopApart"]));
    assert!(!check(&g, adjacent(), &["roomLoopSide"]));
    assert!(!check(&g, entire(), &["roomLoopCover"]));
    assert!(check(
        &g,
        Input {
            unused: vec![2, 3, 6, 7],
            ..entire()
        },
        &["roomLoopCover"]
    ));
    assert!(!check(
        &g,
        Input {
            unused: vec![0, 2, 3, 6, 7],
            ..entire()
        },
        &["roomLoopCover"]
    ));
}

#[test]
fn a_printed_number_can_be_shaded_but_black_neighbors_cannot() {
    let g = grid(3, 3);
    let puzzle = |black| Input {
        black,
        labels: vec![(4, 1)],
        ..board(&g, &[&[0, 1, 2, 5, 8, 7, 6, 3, 0]], &[])
    };
    let keys = ["roomLoopBlack", "roomLoopCover", "roomLoopShade"];
    assert!(check(&g, puzzle(vec![4]), &keys));
    assert!(!check(&g, puzzle(vec![0]), &keys));
    assert!(!check(&g, puzzle(vec![]), &["roomLoopBlack"]));
    assert!(!check(&g, puzzle(vec![1, 4]), &["roomLoopShade"]));
}

#[test]
fn trace_rectangles_straight_through_four_crossings_counting_cells_once() {
    let g = grid(4, 4);
    let a = &[1, 2, 6, 10, 14, 13, 9, 5, 1];
    let b = &[4, 5, 6, 7, 11, 10, 9, 8, 4];
    let crossed = |n| Input {
        labels: vec![(0, n)],
        ..board(&g, &[a, b], &[])
    };
    assert!(check(
        &g,
        crossed(12),
        &["roomLoopRectangles", "roomLoopCount"]
    ));
    assert!(!check(&g, crossed(16), &["roomLoopCount"]));
    for paths in [
        &[][..],
        &[&[0, 1, 2][..]],
        &[&[0, 1, 2, 6, 5, 9, 8, 4, 0][..]],
        &[&[0, 1, 5, 9, 10, 6, 5, 4, 0][..]],
    ] {
        assert!(!check(&g, board(&g, paths, &[]), &["roomLoopRectangles"]));
    }
}

#[test]
fn blocked_cells_are_not_extra_rooms_in_double_back() {
    let g = grid(2, 4);
    let path = &[0, 1, 2, 6, 5, 4, 0];
    let keys = ["roomLoopTwice", "roomLoopCover"];
    for borders in [&[[0, 1], [1, 2], [2, 3], [6, 7]][..], &[[0, 1], [1, 2]]] {
        assert!(check(
            &g,
            Input {
                unused: vec![3, 7],
                ..board(&g, &[path], borders)
            },
            &keys
        ));
    }
}

#[test]
fn malformed_room_strokes_and_duplicate_clues_are_unavailable() {
    let g = grid(2, 2);
    let blank = || board(&g, &[], &[]);
    let invalid = |input| evaluate(&g, &mut Report::default(), input).is_none();
    assert!(invalid(Input {
        black: vec![4],
        ..blank()
    }));
    assert!(invalid(Input {
        labels: vec![(0, -1), (3, 1)],
        ..blank()
    }));
    assert!(invalid(Input {
        checks: ["typo".to_owned()].into(),
        ..blank()
    }));
    assert!(invalid(Input {
        labels: vec![(0, -1)],
        checks: ["roomLoopSymbols".to_owned()].into(),
        ..blank()
    }));
    assert!(invalid(board(&g, &[&[0, 1, 0]], &[])));
    assert!(invalid(board(&g, &[&[0, 3]], &[])));
    for borders in [vec![[0, 3]], vec![[0, 1], [1, 0]], vec![[1, 5]]] {
        assert!(invalid(Input { borders, ..blank() }));
    }
}

const DIAGONAL: &[&str] = &[
    "roomLoopDegree",
    "roomLoopSingle",
    "diagonalTurn",
    "diagonalRooms",
];

#[test]
fn diagonal_faces_touch_different_sides_and_a_visit_can_cross_a_wall() {
    let g = grid(3, 3);
    let ring = &[0, 1, 4, 5, 8, 7, 6, 3, 0];
    let split = &[[4, 5], [7, 8]];
    let mut puzzle = board(&g, &[ring], split);
    puzzle.labels = vec![(1, 1)];
    puzzle.checks.insert("diagonalTurn".into());
    let mut report = Report::default();
    evaluate(&g, &mut report, puzzle).unwrap();
    assert_eq!(report.bends, vec![(1, terrain::Bend::Dl)]);
    let mut valid = board(&g, &[ring], split);
    valid.labels = vec![(1, 1)];
    assert!(check(&g, valid, DIAGONAL));
    let mut wrong = board(&g, &[ring], split);
    wrong.labels = vec![(1, 2)];
    assert!(!check(&g, wrong, &["diagonalTurn"]));
    let mut missed = board(&g, &[&[0, 1, 4, 3, 0]], split);
    missed.labels = vec![(1, 1)];
    assert!(!check(&g, missed, &["diagonalRooms"]));
    let mut other = board(&g, &[&[2, 1, 4, 3, 6, 7, 8, 5, 2]], &[[3, 4], [6, 7]]);
    other.labels = vec![(1, 2)];
    assert!(check(&g, other, DIAGONAL));
}

#[test]
fn a_half_cell_counts_even_if_it_has_no_neighbors() {
    let g = grid(2, 2);
    let mut corner = board(&g, &[&[0, 1, 3, 2, 0]], &[]);
    corner.labels = vec![(0, 2)];
    assert!(!check(&g, corner, &["diagonalRooms"]));
    let g = grid(3, 3);
    let mut center = board(&g, &[&[1, 2, 5, 4, 1]], &[]);
    center.labels = vec![(4, 1)];
    assert!(check(&g, center, DIAGONAL));
    for lines in [
        &[0, 1, 2, 5, 8, 7, 6, 3, 0][..],
        &[1, 4, 7, 8, 5, 2, 1],
        &[0, 1, 4],
    ] {
        let mut bad = board(&g, &[lines], &[]);
        bad.labels = vec![(4, 1)];
        assert!(!check(&g, bad, &["diagonalTurn"]));
    }
}

#[test]
fn two_visits_to_the_same_room_break_continuity() {
    let g = grid(3, 4);
    let ring = &[0, 1, 2, 3, 7, 11, 10, 6, 5, 9, 8, 4, 0];
    let divided = board(&g, &[ring], &[[4, 8], [5, 9], [6, 10], [7, 11]]);
    assert!(!check(&g, divided, &["diagonalRooms"]));
    assert!(check(&g, board(&g, &[ring], &[]), DIAGONAL));
    assert!(!check(&g, board(&g, &[], &[]), DIAGONAL));
}

#[test]
fn invalid_split_requests_are_not_answers() {
    let g = grid(2, 2);
    for labels in [
        vec![(0, 0)],
        vec![(4, 1)],
        vec![(1, 2), (1, 1)],
        vec![(1, 3)],
    ] {
        let mut input = board(&g, &[], &[]);
        input.labels = labels;
        input.checks.insert("diagonalTurn".into());
        assert!(evaluate(&g, &mut Report::default(), input).is_none());
    }
    let mut input = board(&g, &[], &[]);
    input.black.push(2);
    input.checks.insert("diagonalRooms".into());
    assert!(evaluate(&g, &mut Report::default(), input).is_none());
}

#[test]
fn rail_sections_span_borders_and_include_turns() {
    let g = grid(2, 4);
    let ring = &[&[0, 1, 2, 3, 7, 6, 5, 4, 0][..]];
    let walls = [[0, 1], [4, 5], [2, 3], [6, 7]];
    let ok = |middle| {
        check(
            &g,
            Input {
                lengths: vec![(0, vec![1, 3]), (1, vec![middle]), (3, vec![1, UNKNOWN])],
                ..board(&g, ring, &walls)
            },
            &[
                "roomLoopDegree",
                "roomLoopSingle",
                "roomLoopCover",
                "railLengths",
            ],
        )
    };
    assert!(ok(3));
    assert!(ok(UNKNOWN));
    assert!(!ok(1));
    assert!(!ok(2));
}

#[test]
fn rail_lists_merge_and_unknowns_consume_distinct_lengths() {
    let g = grid(2, 4);
    let ok = |list| {
        check(
            &g,
            Input {
                lengths: vec![(0, vec![1]), (5, list)],
                ..board(&g, &[&[0, 1, 2, 3, 7, 6, 5, 4, 0]], &[])
            },
            &["railLengths"],
        )
    };
    assert!(ok(vec![1, 3]));
    assert!(ok(vec![UNKNOWN]));
    assert!(!ok(vec![1]));
    assert!(!ok(vec![UNKNOWN, UNKNOWN]));
    assert!(!ok(vec![2]));
}

#[test]
fn unused_squares_are_skipped_without_splitting_a_rail_room() {
    let g = grid(3, 4);
    // The labeled room consists of slots 1, 4 and 5. Its two tracks
    // are joined in the room map via the unused square at 5.
    let walls = [[0, 1], [1, 2], [0, 4], [4, 8], [5, 6], [5, 9]];
    assert!(check(
        &g,
        Input {
            lengths: vec![(1, vec![2]), (4, vec![3])],
            unused: vec![5, 6],
            ..board(&g, &[&[0, 1, 2, 3, 7, 11, 10, 9, 8, 4, 0]], &walls)
        },
        &["roomLoopCover", "railLengths"]
    ));
}

#[test]
fn unknown_illegal_and_duplicate_rail_positions_fail_closed() {
    let g = grid(2, 3);
    for lengths in [
        vec![(1, vec![])],
        vec![(1, vec![0])],
        vec![(1, vec![10])],
        vec![(0, vec![2])],
        vec![(6, vec![1])],
        vec![(1, vec![2]), (1, vec![2])],
    ] {
        let mut input = board(&g, &[], &[]);
        input.checks.insert("railLengths".to_owned());
        input.unused = vec![0];
        input.lengths = lengths;
        assert!(evaluate(&g, &mut Report::default(), input).is_none());
    }
}
