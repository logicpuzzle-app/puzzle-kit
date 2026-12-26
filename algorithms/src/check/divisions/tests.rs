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
