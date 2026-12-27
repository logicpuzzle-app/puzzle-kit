use super::*;

fn input(black: Cells, labels: Labels, names: &[&str]) -> Input {
    Input {
        black,
        labels,
        rooms: None,
        vertices: None,
        boundary: None,
        paths: None,
        dots: None,
        directions: None,
        checks: names.iter().map(|&s| s.to_owned()).collect(),
    }
}

fn check(g: &Grid, test: Input) -> Report {
    let mut report = Report::default();
    evaluate(g, &mut report, test).unwrap();
    report
}

#[test]
fn groups_touching_several_sides_are_counted_once() {
    let g = grid(3, 3);
    let r = check(
        &g,
        input(
            vec![0, 1, 3],
            vec![(4, 3)],
            &["fillTouch", "fillMines", "fillSides"],
        ),
    );
    assert!(r.checks["fillTouch"].ok && r.checks["fillMines"].ok);
    assert!(!r.checks["fillSides"].ok);
    let wrong = check(&g, input(vec![0, 1, 3], vec![(4, 6)], &["fillTouch"]));
    let mut cells = wrong.checks["fillTouch"].elements.clone().unwrap();
    cells.sort_unstable();
    assert_eq!(cells, vec![0, 1, 3, 4]);
}

#[test]
fn sight_stops_at_the_first_opposite_colour() {
    let g = grid(1, 7);
    let r = check(
        &g,
        input(
            vec![1, 4, 5],
            vec![(3, 2)],
            &["fillSight", "fillCanal", "fillSeparate"],
        ),
    );
    assert!(r.checks["fillSight"].ok && r.checks["fillCanal"].ok);
    assert_eq!(r.checks["fillSeparate"].elements, Some(vec![4, 5]));
}

#[test]
fn black_numbers_count_diagonally_in_context() {
    let g = grid(3, 3);
    let r = check(
        &g,
        input(
            vec![0, 8, 4],
            vec![(4, 2), (3, 2), (6, UNKNOWN)],
            &["fillContext", "fillGiveWhite"],
        ),
    );
    assert!(r.checks["fillContext"].ok);
    assert!(!r.checks["fillGiveWhite"].ok);
}

#[test]
fn island_sizes_apply_to_every_chain() {
    let g = grid(3, 5);
    let chain = |cells| check(&g, input(cells, vec![], &["fillChain"])).checks["fillChain"].ok;
    assert!(chain(vec![0, 6, 11]));
    assert!(!chain(vec![0, 6, 11, 4]));
    assert!(!chain(vec![0, 6]));
    assert!(!chain(vec![0, 6, 7, 8]));
    let r = check(
        &g,
        input(
            vec![0, 6, 12],
            vec![(0, 3)],
            &["fillCornerArea", "fillIslandArea"],
        ),
    );
    assert!(r.checks["fillCornerArea"].ok);
    assert!(!r.checks["fillIslandArea"].ok);
}

#[test]
fn disconnection_joins_unequal_pieces_across_the_room_boundary() {
    let g = grid(2, 5);
    let inspect = |shaded| {
        let mut request = input(
            shaded,
            vec![],
            &["fillTwoPieces", "fillTwins", "fillBlack", "fillDarkSquare"],
        );
        request.rooms = Some(vec![vec![0, 1, 2, 3, 4], vec![5, 6, 7, 8, 9]]);
        check(&g, request)
    };
    // #.###  Each row is one room. An unequal pair is allowed.
    // ###.#
    let good = inspect(vec![0, 2, 3, 4, 5, 6, 7, 9]);
    assert!(good.checks["fillTwoPieces"].ok && good.checks["fillBlack"].ok);
    assert!(good.checks["fillDarkSquare"].ok && !good.checks["fillTwins"].ok);
    for top in [vec![], vec![0], vec![0, 1], vec![0, 2, 4]] {
        let r = inspect(top);
        assert_eq!(
            r.checks["fillTwoPieces"].elements,
            Some(vec![0, 1, 2, 3, 4])
        );
    }
    let split = inspect(vec![0, 4, 5, 9]);
    assert!(split.checks["fillTwoPieces"].ok && !split.checks["fillBlack"].ok);
    // ###.##  Globally connected despite the square at the right.
    // #.####
    let mut solid = input(
        vec![0, 1, 2, 4, 5, 6, 8, 9, 10, 11],
        vec![],
        &["fillTwoPieces", "fillBlack", "fillDarkSquare"],
    );
    solid.rooms = Some(vec![(0..6).collect(), (6..12).collect()]);
    let square = check(&grid(2, 6), solid);
    assert!(square.checks["fillTwoPieces"].ok);
    assert!(square.checks["fillBlack"].ok && !square.checks["fillDarkSquare"].ok);
}

#[test]
fn pieces_count_only_their_own_room() {
    let g = grid(2, 3);
    let mut request = input(
        vec![0, 2, 3, 4, 5],
        vec![(1, 1)],
        &["fillTwice", "fillTwins", "fillNoContact", "fillOnePiece"],
    );
    request.rooms = Some(vec![vec![0, 1, 2], vec![3, 4, 5]]);
    let r = check(&g, request);
    assert!(r.checks["fillTwice"].ok);
    assert_eq!(r.checks["fillTwins"].elements, Some(vec![3, 4, 5]));
    assert_eq!(r.checks["fillOnePiece"].elements, Some(vec![0, 1, 2]));
    assert!(!r.checks["fillNoContact"].ok);
}

#[test]
fn falling_stones_do_not_shear() {
    let g = grid(4, 2);
    let stones = |black: Cells| {
        let mut request = input(black, vec![], &["fillGravity"]);
        request.rooms = Some(vec![vec![0, 1, 2, 3], vec![4, 5, 6, 7]]);
        check(&g, request).checks["fillGravity"].ok
    };
    assert!(stones(vec![0, 1, 6, 7]));
    assert!(!stones(vec![0, 1, 4, 6]));
    assert!(!stones(vec![0, 1, 6]));
    let mut request = input(vec![0, 1, 2, 5], vec![], &["fillGravity"]);
    request.rooms = Some(vec![vec![0, 1, 2, 4, 6], vec![3, 5, 7]]);
    assert!(check(&g, request).checks["fillGravity"].ok);
}

#[test]
fn a_corner_sees_one_cell_and_slots_cannot_be_guessed() {
    let g = grid(1, 2);
    let mut request = input(vec![0], vec![], &["fillVertex"]);
    request.vertices = Some(vec![Some(1), Some(1), Some(0), None, None, None]);
    assert!(check(&g, request).checks["fillVertex"].ok);
    for invalid in [
        input(vec![2], vec![], &["fillBlack"]),
        input(vec![1, 1], vec![], &["fillBlack"]),
        input(vec![], vec![(2, 1)], &["fillWhite"]),
        input(vec![], vec![], &["fillTotal"]),
        input(vec![], vec![], &["fillVertex"]),
        input(vec![], vec![], &["unknown"]),
    ] {
        assert!(evaluate(&g, &mut Report::default(), invalid).is_none());
    }
}

#[test]
fn chain_shapes_allow_repeats_only_in_different_chains() {
    let g = grid(4, 6);
    let unique = |black| {
        check(&g, input(black, vec![], &["fillDistinctChain"])).checks["fillDistinctChain"].ok
    };
    assert!(unique(vec![0, 7, 8, 4, 11, 17]));
    assert!(!unique(vec![0, 1, 8, 14]));
    assert!(!unique(vec![0, 1]));
    // A mirrored L touching another L at a corner.
    assert!(!unique(vec![0, 6, 12, 13, 20, 21, 15, 9]));
    assert!(unique(vec![0, 6, 12, 13, 20, 21, 22, 23]));
}

#[test]
fn white_and_black_areas_require_independent_labels() {
    let g = grid(2, 3);
    for (labels, expected) in [
        (vec![(0, 2), (1, 4)], [true, true]),
        (vec![(0, UNKNOWN), (5, UNKNOWN)], [true, true]),
        (vec![(0, 2), (3, 2)], [false, false]),
        (vec![(0, 3), (1, 4)], [false, true]),
    ] {
        let r = check(&g, input(vec![0, 3], labels, &["fillDarkArea", "fillArea"]));
        assert_eq!(
            [r.checks["fillDarkArea"].ok, r.checks["fillArea"].ok],
            expected
        );
    }
}

#[test]
fn letters_are_scoped_to_white_components() {
    let g = grid(2, 3);
    let letters =
        |labels| check(&g, input(vec![1, 4], labels, &["fillLetters"])).checks["fillLetters"].ok;
    assert!(letters(vec![(0, 1), (3, 1), (2, 2)]));
    assert!(!letters(vec![(0, 1), (2, 1)]));
    assert!(!letters(vec![(0, 1), (3, 3), (2, 2)]));
    assert!(!letters(vec![(0, 1)]));
}

#[test]
fn black_statement_counts_itself_and_white_counts_the_corners() {
    let g = grid(2, 2);
    let truth = |labels| check(&g, input(vec![0], labels, &["fillTruth"])).checks["fillTruth"].ok;
    assert!(truth(vec![(0, 0), (3, 1)]));
    assert!(!truth(vec![(0, 1)]));
    assert!(!truth(vec![(3, 0)]));
    assert!(truth(vec![(0, UNKNOWN), (3, UNKNOWN)]));
}

#[test]
fn short_islands_must_let_white_reach_a_side() {
    let g = grid(3, 3);
    let b = |black| {
        check(
            &g,
            input(
                black,
                vec![],
                &["fillShort", "fillSingles", "fillWhiteEdge"],
            ),
        )
    };
    let report = b(vec![1, 3, 5, 7]);
    assert!(report.checks["fillShort"].ok);
    assert!(!report.checks["fillSingles"].ok);
    assert_eq!(report.checks["fillWhiteEdge"].elements, Some(vec![4]));
    let report = b(vec![0, 1, 5]);
    assert!(report.checks.values().all(|v| v.ok));
    assert!(!b(vec![0, 1, 2]).checks["fillShort"].ok);
}

#[test]
fn white_tetrominoes_may_be_square_but_adjacent_shapes_must_differ() {
    let g = grid(2, 5);
    let board = |black| {
        let mut test = input(black, vec![], &["fillFourWhite", "fillDifferentWhite"]);
        test.rooms = Some(vec![vec![0, 1, 5, 6], vec![2, 3, 4, 7, 8, 9]]);
        check(&g, test)
    };
    let report = board(vec![4, 9]);
    assert!(report.checks["fillFourWhite"].ok);
    assert!(!report.checks["fillDifferentWhite"].ok);
    assert!(board(vec![2, 7]).checks.values().all(|v| v.ok));
    assert!(board(vec![7, 8]).checks.values().all(|v| v.ok));
    assert!(!board(vec![3, 8]).checks["fillFourWhite"].ok);
}

#[test]
fn tile_city_counts_each_room_once() {
    let g = grid(2, 3);
    let board = |rooms, n| {
        let mut test = input(vec![], vec![(0, n)], &["fillRoomSeries", "fillCityLabels"]);
        test.rooms = Some(rooms);
        check(&g, test)
    };
    let rooms = vec![vec![0], vec![1, 2], vec![3, 4, 5]];
    assert!(board(rooms.clone(), 3).checks.values().all(|v| v.ok));
    assert!(!board(rooms, 2).checks["fillCityLabels"].ok);
    assert!(!board(vec![vec![0, 1, 2], vec![3, 4, 5]], 3).checks["fillRoomSeries"].ok);
}

use boundary::Boundary;

#[test]
fn prescribed_sizes_distinguish_lines_rooms_and_islands() {
    let mut puzzle = input(
        vec![0, 4, 8],
        vec![],
        &[
            "fillLineQuota",
            "fillRoomQuota",
            "fillFixedArea",
            "fillApart",
        ],
    );
    puzzle.rooms = Some(vec![vec![0, 1, 3, 4], vec![2, 5], vec![6, 7, 8]]);
    puzzle.boundary = Some(Boundary {
        quota: Some(1),
        ..Default::default()
    });
    let results = check(&grid(3, 3), puzzle).checks;
    assert!(results["fillLineQuota"].ok && results["fillFixedArea"].ok);
    assert!(!results["fillRoomQuota"].ok && !results["fillApart"].ok);
    let mut puzzle = input(vec![0, 1, 4], vec![], &["fillFixedArea"]);
    puzzle.boundary = Some(Boundary {
        quota: Some(2),
        ..Default::default()
    });
    assert_eq!(
        check(&grid(1, 5), puzzle).checks["fillFixedArea"].elements,
        Some(vec![4])
    );
}

#[test]
fn streams_read_rows_then_columns_in_physical_order() {
    let test = |index, entries| {
        let mut puzzle = input(vec![0, 1, 3, 5, 6, 12], vec![], &["fillStreams"]);
        let mut lines = vec![None; 9];
        lines[index] = entries;
        puzzle.boundary = Some(Boundary {
            runs: Some(lines),
            ..Default::default()
        });
        check(&grid(2, 7), puzzle).checks["fillStreams"].ok
    };
    assert!(test(0, None));
    assert!(test(0, Some(vec![2, -1, 2])));
    assert!(test(0, Some(vec![-2, 1, -2])));
    assert!(!test(0, Some(vec![1, -2])));
    assert!(test(7, Some(vec![2])));
    assert!(!test(7, Some(vec![1])));
    assert!(test(4, Some(vec![-2])));
    assert!(!test(4, Some(vec![-1])));
}

#[test]
fn streams_reject_unknown_tokens_and_overlong_clues() {
    use crate::clues::stream_fits;
    assert!(stream_fits(5, &[2, -2, 2]));
    assert!(stream_fits(5, &[-1, 2]));
    assert!(!stream_fits(5, &[2, -2, 3]));
    assert!(!stream_fits(2, &[-1, -2]));
    for ns in [vec![], vec![0], vec![-3], vec![4096], vec![i64::MAX]] {
        assert!(!stream_fits(5000, &ns));
    }
}

#[test]
fn missing_run_clues_are_free_and_lengths_form_a_multiset() {
    let test = |runs| {
        let mut puzzle = input(vec![0, 1, 3, 5, 6], vec![], &["fillLooseRuns"]);
        let mut lines = vec![None; 8];
        lines[0] = runs;
        puzzle.boundary = Some(Boundary {
            runs: Some(lines),
            ..Default::default()
        });
        check(&grid(1, 7), puzzle).checks["fillLooseRuns"].ok
    };
    assert!(test(None));
    assert!(test(Some(vec![1, 2, 2])));
    assert!(!test(Some(vec![1, 1, 2])));
    assert!(!test(Some(vec![0])));
}

#[test]
fn rows_then_columns_and_explicit_zero_on_a_supplied_mask() {
    let test = |n| {
        let mut puzzle = input(vec![2, 4], vec![], &["fillLineCount"]);
        puzzle.boundary = Some(Boundary {
            totals: Some(vec![Some(1), None, n, Some(1), Some(1)]),
            ..Default::default()
        });
        check(&grid(2, 3), puzzle).checks["fillLineCount"].ok
    };
    assert!(test(Some(0)) && test(None) && !test(Some(1)));
}

#[test]
fn a_snake_may_turn_but_may_not_touch_or_branch() {
    let test = |black, labels| {
        let report = check(
            &grid(3, 3),
            input(black, labels, &["fillSnake", "fillBlack"]),
        );
        report.checks["fillSnake"].ok && report.checks["fillBlack"].ok
    };
    assert!(test(vec![0, 1, 4], vec![(0, 1), (1, 0), (4, 1)]));
    assert!(!test(vec![0, 1, 4], vec![(1, 1)]));
    assert!(!test(vec![0, 1, 4], vec![(0, 0)]));
    assert!(!test(vec![1, 2, 3, 5, 6, 7, 8], vec![]));
    assert!(!test(vec![1, 3, 4, 5], vec![]));
    assert!(!test(vec![0, 1, 3, 4], vec![]));
    assert!(!test(vec![0, 1, 7, 8], vec![]));
}

#[test]
fn a_roof_does_not_connect_pools_below_it_but_a_bottom_channel_does() {
    let test = |black, walls| {
        let mut puzzle = input(black, vec![], &["fillWater"]);
        puzzle.boundary = Some(Boundary {
            walls: Some(walls),
            ..Default::default()
        });
        check(&grid(2, 3), puzzle).checks["fillWater"].ok
    };
    assert!(test(vec![3], vec![(3, 4)]));
    assert!(!test(vec![3], vec![(0, 1)]));
    assert!(!test(vec![0, 3, 4, 5], vec![(0, 1)]));
    assert!(test(vec![3, 4, 5], vec![(0, 1)]));
    assert!(test(vec![0, 3], vec![(0, 1), (4, 3)]));
    assert!(!test(vec![0], vec![(0, 1), (4, 3)]));
}

#[test]
fn camps_are_balanced_locally_even_when_individual_pairs_are_ambiguous() {
    let test = |g: &Grid, black, trees: Cells| {
        let report = check(
            g,
            input(
                black,
                trees.into_iter().map(|i| (i, 1)).collect(),
                &["fillApart", "fillCamps"],
            ),
        );
        report.checks["fillApart"].ok && report.checks["fillCamps"].ok
    };
    assert!(test(&grid(3, 3), vec![0, 2, 6, 8], vec![1, 3, 5, 7]));
    assert!(test(&grid(1, 4), vec![0, 2], vec![1, 3]));
    assert!(!test(&grid(1, 7), vec![0, 2, 5], vec![1, 4, 6]));
    assert!(!test(&grid(2, 2), vec![0, 3], vec![1, 2]));
    assert!(!test(&grid(1, 3), vec![0], vec![0]));
}

#[test]
fn stale_ambiguous_or_partial_boundary_data_is_rejected() {
    for walls in [vec![(0, 3)], vec![(0, 1), (1, 0)], vec![(0, 4)]] {
        let mut puzzle = input(vec![], vec![], &["fillWater"]);
        puzzle.boundary = Some(Boundary {
            walls: Some(walls),
            ..Default::default()
        });
        assert!(evaluate(&grid(2, 2), &mut Report::default(), puzzle).is_none());
    }
    for boundary in [
        Boundary {
            quota: Some(0),
            ..Default::default()
        },
        Boundary {
            totals: Some(vec![None; 3]),
            ..Default::default()
        },
        Boundary {
            totals: Some(vec![Some(3); 4]),
            ..Default::default()
        },
    ] {
        let mut puzzle = input(vec![], vec![], &[]);
        puzzle.boundary = Some(boundary);
        assert!(evaluate(&grid(2, 2), &mut Report::default(), puzzle).is_none());
    }
    assert!(
        evaluate(
            &grid(1, 2),
            &mut Report::default(),
            input(vec![], vec![], &["fillLineQuota"])
        )
        .is_none()
    );
}

#[test]
fn point_clues_count_one_two_or_four_incident_cells() {
    use marks::Dot::*;
    let g = grid(2, 2);
    let test = |dots, name| {
        let mut q = input(vec![0, 3], vec![], &[name]);
        q.dots = Some(dots);
        let mut r = Report::default();
        evaluate(&g, &mut r, q)?;
        Some(r.checks[name].ok)
    };
    assert_eq!(
        test(vec![(0, 0, One), (0, 1, One), (1, 2, One)], "fillOneDot"),
        Some(true)
    );
    assert_eq!(test(vec![(1, 1, One)], "fillOneDot"), Some(false));
    assert_eq!(
        test(
            vec![(0, 0, Black), (2, 0, White), (1, 1, Gray), (2, 1, Gray)],
            "fillChainTone"
        ),
        Some(true)
    );
    assert_eq!(test(vec![(1, 1, Black)], "fillChainTone"), Some(false));
    assert_eq!(test(vec![(1, 1, White)], "fillChainTone"), Some(false));
    assert_eq!(test(vec![(2, 2, Gray)], "fillChainTone"), None);
    assert_eq!(test(vec![(0, 0, One), (0, 0, One)], "fillOneDot"), None);
    assert_eq!(test(vec![(1, 1, One), (2, 1, Black)], "fillOneDot"), None);
    assert_eq!(test(vec![(0, 3, One)], "fillOneDot"), None);
}

#[test]
fn equal_intervals_only_apply_to_consecutive_marks() {
    for g in [grid(1, 13), grid(13, 1)] {
        let ok = |marks| check(&g, input(marks, vec![], &["fillNoThree"])).checks["fillNoThree"].ok;
        assert!(!ok(vec![6, 12, 0]));
        assert!(ok(vec![0, 2, 6, 12]));
        assert!(!ok(vec![0, 2, 7, 12]));
    }
}

#[test]
fn distinct_tetrominoes_are_compared_only_at_a_shared_corner() {
    let g = grid(6, 10);
    let inspect = |dark| {
        check(
            &g,
            input(
                dark,
                vec![],
                &["fillFour", "fillCornerNetwork", "fillDifferentTouch"],
            ),
        )
    };
    let valid = inspect(vec![0, 1, 2, 3, 14, 15, 24, 25, 36, 37, 38, 39]);
    assert!(valid.checks.values().all(|c| c.ok));
    let turned = inspect(vec![0, 1, 2, 3, 14, 24, 34, 44]);
    assert!(!turned.checks["fillDifferentTouch"].ok);
    assert!(turned.checks["fillFour"].ok);
    assert!(!inspect(vec![0, 1, 2, 3, 15, 16, 25, 26]).checks["fillCornerNetwork"].ok);
    assert!(!inspect(vec![0, 1, 2, 3, 14, 15, 24]).checks["fillFour"].ok);
}

#[test]
fn arrow_counts_pass_other_clues_and_ignore_the_origin() {
    let g = grid(1, 5);
    let test = |entries| {
        let mut q = input(vec![1, 3], vec![], &["fillArrowWhite", "fillArrowShade"]);
        q.directions = Some(marks::Directions {
            star: None,
            entries,
        });
        let mut r = Report::default();
        evaluate(&g, &mut r, q)?;
        Some((r.checks["fillArrowWhite"].ok, r.checks["fillArrowShade"].ok))
    };
    assert_eq!(
        test(vec![(0, 4, 2), (2, 3, 1), (4, 3, 2), (1, 4, 9)]),
        Some((false, true))
    );
    assert_eq!(
        test(vec![(0, 4, 2), (2, 0, UNKNOWN), (4, 3, 2)]),
        Some((true, true))
    );
    assert_eq!(test(vec![(0, 4, 1)]), Some((false, false)));
    for bad in [
        vec![(0, 0, 1)],
        vec![(5, 2, 0)],
        vec![(0, 5, 2)],
        vec![(0, 1, 0), (0, 2, 0)],
    ] {
        assert_eq!(test(bad), None);
    }
}

#[test]
fn arrows_point_along_the_existing_white_tree_toward_the_star() {
    let g = grid(3, 3);
    let guide = |star, entries| {
        let mut q = input(
            vec![0, 2, 6, 8],
            vec![],
            &["fillWhite", "fillTree", "fillGuide"],
        );
        q.directions = Some(marks::Directions {
            star: Some(star),
            entries,
        });
        check(&g, q).checks.values().all(|c| c.ok)
    };
    assert!(guide(
        1,
        vec![(3, 4, -1), (4, 1, -1), (7, 1, -1), (1, 2, -1), (5, 0, -1)]
    ));
    assert!(!guide(1, vec![(4, 2, -1)]));
    assert!(!guide(1, vec![(0, 4, -1)]));
    assert!(!guide(8, vec![]));
}

#[test]
fn maze_marks_follow_the_unique_submitted_path_not_every_white_cell() {
    let g = grid(3, 3);
    let run =
        |labels| check(&g, input(vec![0, 2, 6, 8], labels, &["fillMaze"])).checks["fillMaze"].ok;
    assert!(run(vec![(1, 1), (7, 2), (4, 3), (5, 4), (3, 4)]));
    assert!(run(vec![(1, 2), (7, 1), (4, 3)]));
    assert!(!run(vec![(1, 1), (7, 2), (5, 3)]));
    assert!(!run(vec![(1, 1), (7, 2), (4, 4)]));
    assert!(!run(vec![(1, 1), (7, 2), (6, 4)]));
    assert!(!run(vec![(1, 1), (7, 2), (3, 6)]));
    assert!(run(vec![(4, 5), (5, 4)]));
    assert!(!run(vec![(4, 5), (5, 3)]));
    assert!(!run(vec![(4, 5), (5, 1)]));
    assert!(!run(vec![(4, 2), (1, 2), (7, 1)]));
    assert!(!run(vec![(1, 1)]));
    assert!(!run(vec![]));
}

#[test]
fn maze_tree_uniform_squares_and_room_consistency_are_independent() {
    let g = grid(3, 3);
    let run = |black: Cells, rooms| {
        let mut v = input(
            black,
            vec![(1, 1), (7, 2)],
            &[
                "fillWhite",
                "fillDarkSquare",
                "fillLightSquare",
                "fillRoomColor",
                "fillTree",
                "fillMaze",
            ],
        );
        v.rooms = Some(rooms);
        check(&g, v)
    };
    let separate = || g.all().map(|i| vec![i]).collect();
    assert!(
        run(vec![0, 2, 6, 8], separate())
            .checks
            .values()
            .all(|r| r.ok)
    );
    let ring = run(vec![4], separate());
    assert!(!ring.checks["fillTree"].ok && ring.checks["fillLightSquare"].ok);
    assert!(!run(vec![], separate()).checks["fillLightSquare"].ok);
    assert!(!run(vec![0, 1, 3, 4], separate()).checks["fillDarkSquare"].ok);
    assert!(!run(vec![3, 4, 5], separate()).checks["fillWhite"].ok);
    assert!(!run(vec![0, 2, 6, 8], vec![g.all().collect()]).checks["fillRoomColor"].ok);
}

#[test]
fn single_cell_exit_and_long_white_corridors_do_not_recurse() {
    for w in [1, 4096] {
        let g = grid(1, w);
        let labels = if w == 1 {
            vec![(0, 5)]
        } else {
            vec![(0, 2), (w - 1, 1), (10, 3)]
        };
        assert!(
            check(&g, input(vec![], labels, &["fillTree", "fillMaze"]))
                .checks
                .values()
                .all(|r| r.ok)
        );
    }
}

#[test]
fn a_white_loop_is_one_nonempty_cycle_covering_exactly_the_unshaded_cells() {
    let g = grid(2, 5);
    let test = |black: Cells, cycles: &[&[usize]]| {
        let mut q = input(black, vec![], &["fillLoopDegree", "fillLoopSingle"]);
        let mut paths = vec![vec![]; 10];
        for cycle in cycles {
            for (&i, &j) in cycle.iter().zip(cycle.iter().cycle().skip(1)) {
                paths[i].push((j, 1));
                paths[j].push((i, 1));
            }
        }
        q.paths = Some(paths);
        check(&g, q)
    };
    let left: &[usize] = &[0, 1, 6, 5];
    let right: &[usize] = &[3, 4, 9, 8];
    assert!(
        test(vec![2, 3, 4, 7, 8, 9], &[left])
            .checks
            .values()
            .all(|c| c.ok)
    );
    assert!(!test(vec![2, 7], &[left, right]).checks["fillLoopSingle"].ok);
    assert!(!test(vec![2, 7], &[left]).checks["fillLoopDegree"].ok);
    assert!(!test(vec![1, 2, 3, 4, 7, 8, 9], &[left]).checks["fillLoopDegree"].ok);
    assert!(!test((0..10).collect(), &[]).checks["fillLoopSingle"].ok);
}

#[test]
fn gray_center_is_a_contradiction_in_a_loop_and_cannot_be_dropped() {
    let mut q = input(vec![], vec![], &["fillChainTone"]);
    q.dots = Some(vec![(2, 2, marks::Dot::Gray)]);
    q.paths = Some(vec![vec![]; 4]);
    let r = check(&grid(2, 2), q);
    assert_eq!(r.checks["fillChainTone"].elements, Some(vec![3]));
}

#[test]
fn three_way_junctions_cannot_be_shaded_or_moved() {
    // The divider between two empty centers meets the rim at two junctions.
    let g = grid(3, 5);
    let run = |labels: Labels| {
        check(
            &g,
            input(
                vec![6, 8],
                labels,
                &["fillRoadJoin", "fillRoadDegree", "fillLightSquare"],
            ),
        )
    };
    assert!(run(vec![(2, 3), (12, 3)]).checks.values().all(|c| c.ok));
    for labels in [
        vec![],
        vec![(2, 3)],
        vec![(2, 3), (6, 3), (12, 3)],
        vec![(3, 3), (12, 3)],
    ] {
        assert!(!run(labels).checks["fillRoadDegree"].ok);
    }
    let plain = |black: Cells| {
        check(
            &g,
            input(
                black,
                vec![],
                &["fillRoadJoin", "fillRoadDegree", "fillLightSquare"],
            ),
        )
    };
    assert!(plain(vec![6, 7, 8]).checks.values().all(|c| c.ok));
    assert!(!plain(vec![2, 7, 12]).checks["fillRoadJoin"].ok);
    assert!(!plain(vec![]).checks["fillLightSquare"].ok);
    assert!(plain((0..15).collect()).checks.values().all(|c| c.ok));
}

#[test]
fn incomplete_routes_and_unexpected_neighborhood_labels_fail_closed() {
    let g = grid(2, 2);
    let mut q = input(vec![], vec![], &["fillLoopDegree"]);
    assert!(evaluate(&g, &mut Report::default(), q).is_none());
    q = input(vec![], vec![], &["fillLoopDegree"]);
    q.paths = Some(vec![vec![(1, 1)], vec![], vec![], vec![]]);
    assert!(evaluate(&g, &mut Report::default(), q).is_none());
    q = input(vec![], vec![(1, 2)], &["fillRoadDegree"]);
    assert!(evaluate(&g, &mut Report::default(), q).is_none());
}
