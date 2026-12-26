use super::*;

fn test(g: &Grid, mut input: Input, key: &str) -> bool {
    let mut report = Report::default();
    input.checks.insert(key.to_owned());
    evaluate(g, &mut report, input).unwrap();
    report.checks[key].ok
}

fn layout(g: &Grid, ids: &[u8]) -> Input {
    assert_eq!(ids.len(), g.len());
    let mut input = Input::default();
    for i in g.all() {
        if ids[i] == 0 {
            input.unused.push(i);
            continue;
        }
        for &j in &g.adj[i] {
            if i < j && ids[j] != 0 && ids[i] != ids[j] {
                input.borders.push([i, j]);
            }
        }
    }
    input
}

#[test]
fn chocolate_needs_two_connected_congruent_halves_and_their_own_counts() {
    let g = grid(2, 3);
    let split = |gray: Cells| Input {
        gray: Some(gray),
        ..Input::default()
    };
    let good = || {
        let mut b = split(vec![0, 3, 4]);
        b.labels = vec![(0, 3), (3, UNKNOWN), (5, 3)];
        b
    };
    for key in [
        "divideBorders",
        "divideHalves",
        "divideTwins",
        "divideHalfArea",
    ] {
        assert!(test(&g, good(), key));
    }
    assert!(!test(&g, split(vec![]), "divideHalves"));
    assert!(!test(&g, split(vec![0, 2, 4]), "divideHalves"));
    assert!(!test(&g, split(vec![0, 1]), "divideTwins"));
    let mut wrong = good();
    wrong.labels[2].1 = 2;
    assert!(!test(&g, wrong, "divideHalfArea"));

    let g = grid(3, 4);
    // Both colours have six connected cells, with different outlines.
    assert!(!test(&g, split(vec![0, 1, 2, 3, 5, 6]), "divideTwins"));
}

#[test]
fn chocolate_never_joins_across_a_wall_and_rejects_bad_overlays() {
    let g = grid(2, 2);
    let base = || {
        let mut b = layout(&g, &[1, 2, 1, 2]);
        b.gray = Some(vec![0, 1]);
        b.labels = vec![(0, 1), (1, 1)];
        b
    };
    for key in ["divideHalves", "divideTwins", "divideHalfArea"] {
        assert!(test(&g, base(), key));
    }
    let mut both = base();
    both.gray = Some(vec![0, 2]);
    assert!(!test(&g, both, "divideHalves"));
    for gray in [vec![4], vec![0, 0]] {
        let mut bad = base();
        bad.gray = Some(gray);
        assert!(evaluate(&g, &mut Report::default(), bad).is_none());
    }
    let mut mixed = base();
    mixed.province_borders = Some(vec![]);
    assert!(evaluate(&g, &mut Report::default(), mixed).is_none());
}

#[test]
fn cities_can_pair_across_a_province_but_cannot_pair_with_themselves() {
    let g = grid(2, 2);
    let make = |cities: &[u8], provinces: &[u8]| {
        let mut b = layout(&g, cities);
        b.province_borders = Some(layout(&g, provinces).borders);
        b
    };
    let twins = || make(&[1, 2, 1, 2], &[1, 2, 1, 2]);
    assert!(test(&g, twins(), "divideNeighbour"));
    let mut counted = make(&[1, 2, 3, 4], &[1, 2, 1, 2]);
    counted.labels = vec![(2, 2), (1, UNKNOWN)];
    assert!(test(&g, counted, "divideCities"));
    let mut too_many = twins();
    too_many.labels = vec![(2, 1), (0, 1)];
    assert!(!test(&g, too_many, "divideCities"));
    let mut wrong = twins();
    wrong.labels = vec![(3, 2)];
    assert!(!test(&g, wrong, "divideCities"));

    let g = grid(3, 3);
    // The central singleton touches all four dominoes but cannot count itself.
    let mut corner = layout(&g, &[1, 1, 2, 3, 4, 2, 3, 5, 5]);
    corner.province_borders = Some(vec![]);
    assert!(!test(&g, corner, "divideNeighbour"));
}

#[test]
fn cities_match_only_by_translation_and_provinces_must_be_closed() {
    let g = grid(3, 4);
    let cities = |ids: &[u8]| {
        let mut b = layout(&g, ids);
        b.province_borders = Some(vec![]);
        b
    };
    // Every domino touches another, but the upright pair have no
    // upright neighbour. The horizontal pairs are stacked.
    assert!(!test(
        &g,
        cities(&[1, 2, 2, 3, 1, 4, 4, 3, 5, 5, 6, 6]),
        "divideNeighbour"
    ));
    assert!(test(
        &g,
        cities(&[1, 2, 3, 3, 1, 2, 4, 4, 5, 5, 6, 6]),
        "divideNeighbour"
    ));
    let mut b = cities(&[1, 2, 3, 3, 1, 2, 4, 4, 5, 5, 6, 6]);
    b.province_borders = Some(vec![[1, 0]]);
    assert!(!test(&g, b, "divideProvince"));
    for bad in [vec![[0, 4]], vec![[1, 0], [0, 1]], vec![[0, 12]]] {
        let mut b = cities(&[1, 2, 3, 3, 1, 2, 4, 4, 5, 5, 6, 6]);
        b.province_borders = Some(bad);
        assert!(evaluate(&g, &mut Report::default(), b).is_none());
    }
}

#[test]
fn la_paz_counts_the_whole_axis_of_each_domino_and_both_labels() {
    for (h, w) in [(2, 3), (3, 2)] {
        let g = grid(h, w);
        let (rooms, blacks, pair, other) = if h == 2 {
            ([1, 1, 2, 3, 4, 4], [2, 3], 1, 5)
        } else {
            ([1, 3, 1, 4, 2, 4], [4, 1], 2, 5)
        };
        let good = || {
            let mut b = layout(&g, &rooms);
            b.shaded = Some(blacks.to_vec());
            b.labels = vec![(0, 1), (pair, UNKNOWN), (other, 1)];
            b
        };
        for key in [
            "divideBorders",
            "divideWhiteClue",
            "divideDomino",
            "divideIsolated",
            "divideBlackCount",
        ] {
            assert!(test(&g, good(), key));
        }
        let mut wrong = good();
        wrong.labels[1].1 = 0;
        assert!(!test(&g, wrong, "divideBlackCount"));
        let mut covered = good();
        covered.labels.push((blacks[0], UNKNOWN));
        assert!(!test(&g, covered, "divideWhiteClue"));
    }
}

#[test]
fn la_paz_requires_boundaries_next_to_black_and_rejects_adjacent_shading() {
    let g = grid(1, 4);
    let mut b = layout(&g, &[1, 1, 2, 3]);
    b.shaded = Some(vec![2, 3]);
    assert!(!test(&g, b, "divideIsolated"));
    let mut missing = layout(&g, &[1, 1, 1, 2]);
    missing.shaded = Some(vec![0, 3]);
    assert!(!test(&g, missing, "divideDomino"));
    let mut repeated = layout(&g, &[1, 2, 2, 3]);
    repeated.shaded = Some(vec![0, 0]);
    assert!(evaluate(&g, &mut Report::default(), repeated).is_none());
}

#[test]
fn la_paz_distinguishes_zero_and_an_unspecified_count() {
    let g = grid(3, 3);
    // Only the upper right cell is black.
    // The other four dominoes are horizontal at top and bottom left,
    // vertical at the right, and horizontal across the remaining row.
    let mut b = layout(&g, &[1, 1, 2, 3, 3, 4, 5, 5, 4]);
    b.shaded = Some(vec![2]);
    b.labels = vec![(0, 1), (1, UNKNOWN), (3, 0), (4, 0), (5, 1), (7, 0), (8, 1)];
    assert!(test(&g, b, "divideBlackCount"));
}

#[test]
fn narrowfence_compares_full_outlines_including_rotations() {
    let g = grid(2, 3);
    let different = |signs| {
        let mut d = layout(&g, &[1, 1, 2, 1, 2, 2]);
        d.labels = signs;
        d
    };
    for key in [
        "divideBorders",
        "divideMark",
        "divideNonRect",
        "divideCongruent",
        "divideBlock",
    ] {
        assert!(test(&g, different(vec![(0, 1), (2, 2)]), key));
        assert!(test(&g, different(vec![(0, UNKNOWN), (2, UNKNOWN)]), key));
    }
    for key in ["divideCongruent", "divideBlock"] {
        assert!(!test(&g, different(vec![(1, 3), (5, 3)]), key));
    }
    for signs in [vec![], vec![(0, 1)], vec![(0, 1), (1, UNKNOWN), (2, 2)]] {
        assert!(!test(&g, different(signs), "divideMark"));
    }
    for n in [0, 5] {
        let mut d = different(vec![(1, n), (5, 1)]);
        d.checks.insert("divideMark".into());
        assert!(evaluate(&g, &mut Report::default(), d).is_none());
    }
}

#[test]
fn narrowfence_unknown_rooms_still_forbid_rectangles() {
    let g = grid(2, 3);
    let plan = |ids: &[u8], n| {
        let mut d = layout(&g, ids);
        d.labels = vec![(0, n)];
        d
    };
    let rectangle = &[1, 1, 0, 1, 1, 0];
    assert!(!test(&g, plan(rectangle, UNKNOWN), "divideNonRect"));
    let notched = &[1, 1, 1, 1, 1, 0];
    assert!(test(&g, plan(notched, 4), "divideNonRect"));
    assert!(!test(&g, plan(notched, 4), "divideBlock"));
    assert!(test(&g, plan(notched, UNKNOWN), "divideBlock"));
    assert!(test(&g, plan(&[1, 1, 0, 1, 0, 0], 4), "divideBlock"));
}

#[test]
fn malformed_sides_are_unavailable_but_short_walls_are_reported() {
    let g = grid(2, 2);
    let invalid = |input| evaluate(&g, &mut Report::default(), input).is_none();
    for borders in [
        vec![[0, 0]],
        vec![[1, 2]],
        vec![[2, 4]],
        vec![[3, 2], [2, 3]],
    ] {
        assert!(invalid(Input {
            borders,
            ..Input::default()
        }));
    }
    assert!(invalid(Input {
        unused: vec![1],
        borders: vec![[1, 3]],
        ..Input::default()
    }));
    assert!(invalid(Input {
        unused: vec![0],
        labels: vec![(0, 1)],
        ..Input::default()
    }));
    assert!(invalid(Input {
        arrows: vec![(0, 0)],
        ..Input::default()
    }));
    assert!(invalid(Input {
        arrows: vec![(0, 3)],
        compass: vec![(0, [0; 4])],
        ..Input::default()
    }));
    assert!(!test(
        &g,
        Input {
            borders: vec![[0, 1]],
            ..Input::default()
        },
        "divideBorders"
    ));
    assert!(test(&g, layout(&g, &[1, 2, 1, 2]), "divideBorders"));
}

#[test]
fn counts_the_frame_unused_neighbors_and_submitted_sides_once() {
    let g = grid(2, 3);
    let input = || layout(&g, &[1, 1, 0, 1, 1, 0]);
    assert!(test(&g, input(), "divideFour"));
    assert!(!test(&g, input(), "divideFive"));
    assert!(test(
        &g,
        Input {
            labels: vec![(0, 2), (1, 2), (3, -1)],
            ..input()
        },
        "divideSides"
    ));
    assert!(!test(
        &g,
        Input {
            labels: vec![(1, 1)],
            ..input()
        },
        "divideSides"
    ));
    let shuffled = Grid::new(Board {
        height: 2,
        width: 2,
        cells: vec![
            (1, 0, vec![3, 1]),
            (1, 1, vec![2, 0]),
            (0, 1, vec![3, 1]),
            (0, 0, vec![0, 2]),
        ],
    })
    .unwrap();
    assert!(test(
        &shuffled,
        Input {
            labels: vec![(0, 3), (3, 2)],
            ..layout(&shuffled, &[1, 2, 1, 1])
        },
        "divideSides"
    ));
}

#[test]
fn araf_uses_two_strict_bounds_in_either_order() {
    let g = grid(1, 3);
    for (a, b, ok) in [
        (1, 4, true),
        (5, 2, true),
        (1, 2, false),
        (-1, 1, true),
        (3, -1, false),
        (-1, -1, true),
    ] {
        assert_eq!(
            test(
                &g,
                Input {
                    labels: vec![(0, a), (2, b)],
                    ..Input::default()
                },
                "divideBetween"
            ),
            ok
        );
    }
    assert!(!test(
        &g,
        Input {
            labels: vec![(0, 2)],
            ..Input::default()
        },
        "divideBetween"
    ));
}

#[test]
fn adjacent_triominoes_keep_their_orientation() {
    let g = grid(2, 3);
    let same = || layout(&g, &[1, 1, 1, 2, 2, 2]);
    let rotated = || layout(&g, &[1, 1, 2, 1, 2, 2]);
    assert!(test(&g, same(), "divideThree"));
    assert!(!test(&g, same(), "divideHetero"));
    assert!(test(&g, rotated(), "divideHetero"));
    assert!(!test(&g, rotated(), "divideMat"));
    assert!(!test(&g, same(), "divideTouch"));
    assert!(test(
        &g,
        Input {
            labels: vec![(2, 3)],
            ..same()
        },
        "divideLength"
    ));
    assert!(!test(
        &g,
        Input {
            labels: vec![(0, -1), (2, 3)],
            ..same()
        },
        "divideLength"
    ));
}

#[test]
fn a_square_can_have_multiple_labels_but_no_four_way_join() {
    let g = grid(2, 2);
    assert!(test(&g, Input::default(), "divideSquare"));
    assert!(test(
        &g,
        Input {
            labels: vec![(0, 2), (3, 2)],
            ..Input::default()
        },
        "divideSideLength"
    ));
    assert!(!test(
        &g,
        Input {
            labels: vec![(0, 4)],
            ..Input::default()
        },
        "divideSideLength"
    ));
    assert!(!test(&g, layout(&g, &[1, 2, 3, 4]), "divideCross"));
    assert!(test(&g, layout(&g, &[1, 1, 2, 3]), "divideCross"));
    assert!(!test(&g, layout(&g, &[1, 1, 2, 3]), "divideSquare"));
}

#[test]
fn repeated_letters_match_exact_offsets_and_different_letters_reject_reflections() {
    let g = grid(2, 3);
    let good = |a, b, n| {
        test(
            &g,
            Input {
                labels: vec![(a, 1), (b, n)],
                ..layout(&g, &[1, 1, 1, 2, 2, 2])
            },
            "divideLetter",
        )
    };
    assert!(good(0, 3, 1));
    assert!(!good(0, 4, 1));
    assert!(!good(0, 3, 27));
    assert!(!test(
        &g,
        Input {
            labels: vec![(0, 1), (2, 2)],
            ..layout(&g, &[1, 1, 2, 1, 2, 2])
        },
        "divideLetter"
    ));
    assert!(test(
        &g,
        Input {
            labels: vec![(0, 1), (2, 27)],
            ..layout(&g, &[1, 1, 2, 1, 1, 2])
        },
        "divideLetter"
    ));
}

#[test]
fn arms_point_from_their_end_toward_the_elbow() {
    let g = grid(2, 3);
    let arms = || layout(&g, &[1, 1, 2, 1, 2, 2]);
    assert!(test(&g, arms(), "divideElbow"));
    assert!(!test(&g, Input::default(), "divideElbow"));
    assert!(test(
        &g,
        Input {
            labels: vec![(0, 3), (5, -1)],
            ..arms()
        },
        "divideCorner"
    ));
    assert!(!test(
        &g,
        Input {
            labels: vec![(1, -1)],
            ..arms()
        },
        "divideCorner"
    ));
    assert!(!test(
        &g,
        Input {
            labels: vec![(5, 2)],
            ..arms()
        },
        "divideCorner"
    ));
    assert!(test(
        &g,
        Input {
            arrows: vec![(1, 3), (2, 2), (3, 1), (4, 4)],
            ..arms()
        },
        "divideArrow"
    ));
    assert!(!test(
        &g,
        Input {
            arrows: vec![(1, 4)],
            ..arms()
        },
        "divideArrow"
    ));
    assert!(!test(
        &g,
        Input {
            arrows: vec![(0, 2)],
            ..arms()
        },
        "divideArrow"
    ));
}

#[test]
fn compass_counts_whole_half_planes_and_requires_one_mark_per_room() {
    let g = grid(2, 3);
    let input = |compass| {
        test(
            &g,
            Input {
                compass,
                ..Input::default()
            },
            "divideCompass",
        )
    };
    assert!(input(vec![(1, [0, 2, 3, 2])]));
    assert!(input(vec![(3, [-1, 4, 0, 0])]));
    assert!(!input(vec![(1, [0, 1, 3, 2])]));
    assert!(!input(vec![]));
    assert!(!input(vec![(0, [-1; 4]), (1, [-1; 4])]));
}

#[test]
fn recognizes_both_alphabets_and_repeated_letters() {
    let check = |key, n, sketch: &[&str]| {
        let width = sketch.iter().map(|r| r.len()).max().unwrap();
        let g = grid(sketch.len(), width);
        let cells: Vec<_> = g
            .all()
            .map(|i| {
                let (y, x) = g.pos[i];
                u8::from(sketch[y].as_bytes().get(x) == Some(&b'#'))
            })
            .collect();
        let mut input = layout(&g, &cells);
        let active = cells
            .iter()
            .enumerate()
            .filter_map(|(i, &k)| (k == 1).then_some(i));
        input.labels = active.clone().map(|i| (i, n)).collect();
        assert!(test(&g, input, key), "{key} {n}");
        let mut wrong = layout(&g, &cells);
        wrong.labels = active
            .enumerate()
            .map(|(order, i)| (i, if order == 1 { n + 1 } else { n }))
            .collect();
        assert!(!test(&g, wrong, key));
        assert!(test(&g, layout(&g, &cells), key));
    };
    check("divideTetromino", 0, &["####"]);
    check("divideTetromino", 1, &["###", "#"]);
    check("divideTetromino", 2, &["##", "##"]);
    check("divideTetromino", 3, &[".##", "##"]);
    check("divideTetromino", 4, &["###", ".#"]);
    check("dividePentomino", 0, &[".##", "##.", ".#."]);
    check("dividePentomino", 1, &["#####"]);
    check("dividePentomino", 2, &["####", "#"]);
    check("dividePentomino", 3, &["##..", ".###"]);
    check("dividePentomino", 4, &["##", "##", "#"]);
    check("dividePentomino", 5, &["###", ".#", ".#"]);
    check("dividePentomino", 6, &["#.#", "###"]);
    check("dividePentomino", 7, &["#..", "#..", "###"]);
    check("dividePentomino", 8, &["#..", "##.", ".##"]);
    check("dividePentomino", 9, &[".#.", "###", ".#."]);
    check("dividePentomino", 10, &[".#..", "####"]);
    check("dividePentomino", 11, &["##.", ".#.", ".##"]);
}

#[test]
fn rotated_or_reflected_neighbors_are_not_distinct() {
    let g = grid(2, 4);
    let mut equal = layout(&g, &[1, 1, 1, 2, 1, 2, 2, 2]);
    equal.labels = vec![(0, 1), (4, 1), (6, 1)];
    assert!(test(&g, equal, "divideTetromino"));
    assert!(!test(
        &g,
        layout(&g, &[1, 1, 1, 2, 1, 2, 2, 2]),
        "divideDistinct"
    ));
    let g = grid(4, 4);
    assert!(test(
        &g,
        layout(&g, &[1, 1, 0, 0, 1, 1, 0, 0, 0, 0, 2, 2, 0, 0, 2, 2]),
        "divideDistinct"
    ));
    assert!(test(
        &g,
        layout(&g, &[1, 1, 0, 0, 1, 1, 0, 0, 2, 2, 2, 2, 0, 0, 0, 0]),
        "divideDistinct"
    ));
}

#[test]
fn lists_consume_each_distinct_maximal_run_once() {
    // The top row has runs of length 1 and 3. The lower row has one of
    // length 5. Columns contribute lengths 1 and 2.
    let g = grid(2, 5);
    let base = || layout(&g, &[1, 0, 1, 1, 1, 1, 1, 1, 1, 1]);
    let check_runs = |clue| {
        test(
            &g,
            Input {
                lengths: vec![(4, clue)],
                ..base()
            },
            "divideRuns",
        )
    };
    assert!(check_runs(vec![5, 1, 3, 2]));
    assert!(check_runs(vec![2, -1, -1, 1]));
    assert!(!check_runs(vec![1, 2, 3]));
    assert!(!check_runs(vec![1, 2, 4, -1]));
    assert!(!check_runs(vec![1, 2, 2, -1]));
    assert!(!check_runs(vec![1, 2, 3, 5, -1]));
    assert!(!test(&g, base(), "divideRuns"));
    assert!(!test(
        &g,
        Input {
            lengths: vec![(4, vec![3, 5]), (9, vec![1, 2])],
            ..base()
        },
        "divideRuns"
    ));
    assert!(test(
        &g,
        Input {
            lengths: vec![(1, vec![2]), (9, vec![2, 3])],
            ..layout(&g, &[1, 1, 2, 2, 2, 1, 1, 2, 2, 2])
        },
        "divideRuns"
    ));
}

#[test]
fn malformed_run_lists_do_not_become_wildcards() {
    let g = grid(1, 2);
    for lengths in [
        vec![(1, vec![])],
        vec![(0, vec![0])],
        vec![(0, vec![-2])],
        vec![(1, vec![10])],
        vec![(1, vec![1; 10])],
        vec![(2, vec![1])],
        vec![(0, vec![-1]), (0, vec![1])],
    ] {
        assert!(
            evaluate(
                &g,
                &mut Report::default(),
                Input {
                    lengths,
                    ..Input::default()
                }
            )
            .is_none()
        );
    }
    for extra in [
        Input {
            labels: vec![(0, 1)],
            ..Input::default()
        },
        Input {
            unused: vec![0],
            ..Input::default()
        },
    ] {
        assert!(
            evaluate(
                &g,
                &mut Report::default(),
                Input {
                    lengths: vec![(0, vec![-1])],
                    ..extra
                }
            )
            .is_none()
        );
    }
}
